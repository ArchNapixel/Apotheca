import { apiServer } from "@/lib/api-server";
import {
  AdminPaymentRow,
  PaymentsClient,
} from "@/components/admin/payments-client";

export default async function AdminPaymentsPage() {
  const { data } = await apiServer<{
    payments: AdminPaymentRow[];
    pharmacies: { id: string; name: string }[];
  }>("/api/admin/payments");

  return (
    <PaymentsClient
      initialPayments={data?.payments ?? []}
      pharmacies={data?.pharmacies ?? []}
    />
  );
}
