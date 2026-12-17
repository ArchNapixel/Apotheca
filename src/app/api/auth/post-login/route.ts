import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth, isSuperAdminEmail } from "@/lib/auth/server";
import { db } from "@/db";
import { pharmacies, pharmacyMembers, plans, subscriptions } from "@/db/schema";
import {
  cleanText,
  extractFieldErrors,
  postLoginSchema,
} from "@/lib/validation/auth";

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "pharmacy"}-${suffix}`;
}

// Per-instance in-flight guard against rapid duplicate sign-up POSTs
const inFlightProvision = new Set<string>();

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  const user = session?.user;

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Super Admin routes directly to /admin
  if (isSuperAdminEmail(user.email)) {
    return NextResponse.json({ redirectTo: "/admin", role: "super_admin" });
  }

  // Strictly parse and validate optional JSON body
  let rawBody: unknown = {};
  const rawText = await request.text();
  if (rawText.trim().length > 0) {
    try {
      rawBody = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }
    if (
      typeof rawBody !== "object" ||
      rawBody === null ||
      Array.isArray(rawBody)
    ) {
      return NextResponse.json(
        { error: "Request body must be a JSON object." },
        { status: 400 }
      );
    }
  }

  const parsed = postLoginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please fix the highlighted registration fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      },
      { status: 400 }
    );
  }

  // Check if user already belongs to a pharmacy
  const existing = await db
    .select()
    .from(pharmacyMembers)
    .where(eq(pharmacyMembers.userId, user.id))
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json({
      redirectTo: "/app",
      role: existing[0].role,
    });
  }

  const { pharmacyName, phone, address } = parsed.data;

  // Provision Pharmacy + Trial Subscription on initial owner registration
  if (pharmacyName && phone) {
    if (inFlightProvision.has(user.id)) {
      return NextResponse.json({ redirectTo: "/app", role: "owner" });
    }
    inFlightProvision.add(user.id);
    try {
      // Re-check inside lock
      const recheck = await db
        .select()
        .from(pharmacyMembers)
        .where(eq(pharmacyMembers.userId, user.id))
        .limit(1);

      if (recheck.length > 0) {
        return NextResponse.json({
          redirectTo: "/app",
          role: recheck[0].role,
        });
      }

      let [starterPlan] = await db
        .select()
        .from(plans)
        .where(eq(plans.name, "Starter"))
        .limit(1);

      if (!starterPlan) {
        [starterPlan] = await db
          .insert(plans)
          .values({
            name: "Starter",
            monthlyPrice: "999.00",
            maxStaff: 3,
            maxBranches: 1,
            featuresJson: [
              "POS Terminal",
              "FEFO Batch Inventory",
              "Expiry Alerts",
            ],
            isActive: true,
          })
          .returning();
      }

      const safeOwnerName = cleanText(user.name || user.email).slice(0, 60);

      const [createdPharmacy] = await db
        .insert(pharmacies)
        .values({
          name: pharmacyName,
          slug: slugify(pharmacyName),
          address: address && address.length > 0 ? address : "Davao City",
          city: "Davao City",
          phone, // Already normalized to +639XXXXXXXXX
          ownerName: safeOwnerName,
          ownerEmail: user.email.trim().toLowerCase(),
          status: "trial",
        })
        .returning();

      const trialEnds = new Date();
      trialEnds.setDate(trialEnds.getDate() + 14);

      await db.insert(subscriptions).values({
        pharmacyId: createdPharmacy.id,
        planId: starterPlan.id,
        status: "trial",
        trialEndsAt: trialEnds,
        currentPeriodStart: new Date(),
        currentPeriodEnd: trialEnds,
        gracePeriodDays: 5,
      });

      await db.insert(pharmacyMembers).values({
        pharmacyId: createdPharmacy.id,
        userId: user.id,
        fullName: safeOwnerName,
        email: user.email.trim().toLowerCase(),
        role: "owner",
        isActive: true,
      });
    } finally {
      inFlightProvision.delete(user.id);
    }
  }

  return NextResponse.json({ redirectTo: "/app", role: "owner" });
}
