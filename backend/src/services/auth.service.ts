import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { pharmacies, pharmacyMembers, plans, subscriptions } from "../db/schema.js";
import type { AuthenticatedUser } from "../middleware/auth.middleware.js";
import { cleanText } from "../validation/auth.js";

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "pharmacy"}-${suffix}`;
}

const inFlightProvision = new Set<string>();

export async function getMeContext(user: AuthenticatedUser) {
  const membership = await db
    .select({
      role: pharmacyMembers.role,
      isActive: pharmacyMembers.isActive,
      pharmacyId: pharmacies.id,
      pharmacyName: pharmacies.name,
      pharmacyStatus: pharmacies.status,
      city: pharmacies.city,
    })
    .from(pharmacyMembers)
    .innerJoin(pharmacies, eq(pharmacyMembers.pharmacyId, pharmacies.id))
    .where(eq(pharmacyMembers.userId, user.id))
    .limit(1);

  return {
    user,
    membership: membership[0] ?? null,
  };
}

export async function handlePostLogin(
  user: AuthenticatedUser,
  input: { pharmacyName?: string; phone?: string; address?: string }
) {
  if (user.isSuperAdmin) {
    return { redirectTo: "/admin", role: "super_admin" };
  }

  const existing = await db
    .select()
    .from(pharmacyMembers)
    .where(eq(pharmacyMembers.userId, user.id))
    .limit(1);

  if (existing.length > 0) {
    return { redirectTo: "/app", role: existing[0].role };
  }

  const { pharmacyName, phone, address } = input;
  if (pharmacyName && phone) {
    if (inFlightProvision.has(user.id)) {
      return { redirectTo: "/app", role: "owner" };
    }
    inFlightProvision.add(user.id);
    try {
      const recheck = await db
        .select()
        .from(pharmacyMembers)
        .where(eq(pharmacyMembers.userId, user.id))
        .limit(1);

      if (recheck.length > 0) {
        return { redirectTo: "/app", role: recheck[0].role };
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
          phone,
          ownerName: safeOwnerName,
          ownerEmail: user.email,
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
        email: user.email,
        role: "owner",
        isActive: true,
      });
    } finally {
      inFlightProvision.delete(user.id);
    }
  }

  return { redirectTo: "/app", role: "owner" };
}
