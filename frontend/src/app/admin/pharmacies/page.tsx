import { apiServer } from "@/lib/api-server";
import {
  AdminPharmacyRow,
  PharmaciesClient,
  PlanOption,
} from "@/components/admin/pharmacies-client";

export default async function AdminPharmaciesPage() {
  const { data } = await apiServer<{
    pharmacies: AdminPharmacyRow[];
    plans: PlanOption[];
  }>("/api/admin/pharmacies");

  return (
    <PharmaciesClient
      initialPharmacies={data?.pharmacies ?? []}
      plans={data?.plans ?? []}
    />
  );
}
