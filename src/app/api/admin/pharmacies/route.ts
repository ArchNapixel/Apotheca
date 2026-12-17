import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { requireSuperAdminApi } from "@/lib/auth/require-admin";
import { db } from "@/db";
import { pharmacies, pharmacyMembers, plans, subscriptions } from "@/db/schema";
import { createPharmacySchema } from "@/lib/validation/admin";
import { extractFieldErrors } from "@/lib/validation/auth";

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "pharmacy"}-${suffix}`;
}

export async function GET() {
  const { response } = await requireSuperAdminApi();
  if (response) return response;

  const [allPharmacies, allSubs, allPlans, allMembers] = await Promise.all([
    db.select().from(pharmacies).orderBy(desc(pharmacies.createdAt)),
    db.select().from(subscriptions),
    db.select().from(plans),
    db.select().from(pharmacyMembers),
  ]);

  const planMap = new Map(allPlans.map((p) => [p.id, p]));
  const subMap = new Map(allSubs.map((s) => [s.pharmacyId, s]));

  const rows = allPharmacies.map((ph) => {
    const sub = subMap.get(ph.id);
    const plan = sub ? planMap.get(sub.planId) : undefined;
    const staffCount = allMembers.filter(
      (m) => m.pharmacyId === ph.id && m.isActive
    ).length;

    return {
      ...ph,
      planId: plan?.id ?? null,
      planName: plan?.name ?? "Unassigned",
      monthlyPrice: plan ? Number(plan.monthlyPrice) : 0,
      currentPeriodEnd: sub?.currentPeriodEnd ?? null,
      staffCount,
    };
  });

  return NextResponse.json({ pharmacies: rows });
}

export async function POST(request: Request) {
  const { response } = await requireSuperAdminApi();
  if (response) return response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createPharmacySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please fix the highlighted fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const [plan] = await db
    .select()
    .from(plans)
    .where(eq(plans.id, data.planId))
    .limit(1);

  if (!plan) {
    return NextResponse.json(
      {
        error: "Selected plan does not exist.",
        fieldErrors: { planId: "Selected plan does not exist." },
      },
      { status: 400 }
    );
  }

  const [created] = await db
    .insert(pharmacies)
    .values({
      name: data.name,
      slug: slugify(data.name),
      address: data.address,
      city: data.city,
      phone: data.phone,
      tin: data.tin || null,
      ownerName: data.ownerName,
      ownerEmail: data.ownerEmail,
      status: data.status,
    })
    .returning();

  const periodEnd = new Date(`${data.currentPeriodEnd}T23:59:59+08:00`);

  await db.insert(subscriptions).values({
    pharmacyId: created.id,
    planId: plan.id,
    status: data.status,
    trialEndsAt: data.status === "trial" ? periodEnd : null,
    currentPeriodStart: new Date(),
    currentPeriodEnd: periodEnd,
    gracePeriodDays: 5,
  });

  return NextResponse.json({ pharmacy: created }, { status: 201 });
}
