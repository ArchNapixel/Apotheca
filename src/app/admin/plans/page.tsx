import { asc } from "drizzle-orm";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { PlansClient } from "@/components/admin/plans-client";

export default async function AdminPlansPage() {
  const rows = await db.select().from(plans).orderBy(asc(plans.monthlyPrice));

  return <PlansClient initialPlans={rows} />;
}
