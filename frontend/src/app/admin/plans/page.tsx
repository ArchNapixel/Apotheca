import { apiServer } from "@/lib/api-server";
import { AdminPlanRow, PlansClient } from "@/components/admin/plans-client";

export default async function AdminPlansPage() {
  const { data } = await apiServer<{ plans: AdminPlanRow[] }>(
    "/api/admin/plans"
  );

  return <PlansClient initialPlans={data?.plans ?? []} />;
}
