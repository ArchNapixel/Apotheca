import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { pharmacies, pharmacyMembers, plans, subscriptions } from "@/db/schema";
import { PharmaciesClient } from "@/components/admin/pharmacies-client";

export default async function AdminPharmaciesPage() {
  const [allPharmacies, allSubs, allPlans, allMembers] = await Promise.all([
    db.select().from(pharmacies).orderBy(desc(pharmacies.createdAt)),
    db.select().from(subscriptions),
    db.select().from(plans).orderBy(asc(plans.monthlyPrice)),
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
      id: ph.id,
      name: ph.name,
      address: ph.address,
      city: ph.city,
      phone: ph.phone,
      tin: ph.tin,
      ownerName: ph.ownerName,
      ownerEmail: ph.ownerEmail,
      status: ph.status,
      planId: plan?.id ?? null,
      planName: plan?.name ?? "Unassigned",
      monthlyPrice: plan ? Number(plan.monthlyPrice) : 0,
      currentPeriodEnd: sub?.currentPeriodEnd
        ? sub.currentPeriodEnd.toISOString()
        : null,
      staffCount,
    };
  });

  return (
    <PharmaciesClient
      initialPharmacies={rows}
      plans={allPlans.map((p) => ({
        id: p.id,
        name: p.name,
        monthlyPrice: p.monthlyPrice,
      }))}
    />
  );
}
