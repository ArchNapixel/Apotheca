import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { paymentProofs, pharmacies } from "@/db/schema";
import { PaymentsClient } from "@/components/admin/payments-client";

export default async function AdminPaymentsPage() {
  const [payments, allPharmacies] = await Promise.all([
    db
      .select({
        id: paymentProofs.id,
        pharmacyId: paymentProofs.pharmacyId,
        pharmacyName: pharmacies.name,
        amount: paymentProofs.amount,
        paymentMethod: paymentProofs.paymentMethod,
        referenceNumber: paymentProofs.referenceNumber,
        monthsCovered: paymentProofs.monthsCovered,
        status: paymentProofs.status,
        notes: paymentProofs.notes,
        reviewedBy: paymentProofs.reviewedBy,
        reviewedAt: paymentProofs.reviewedAt,
        createdAt: paymentProofs.createdAt,
      })
      .from(paymentProofs)
      .innerJoin(pharmacies, eq(paymentProofs.pharmacyId, pharmacies.id))
      .orderBy(desc(paymentProofs.createdAt)),
    db
      .select({ id: pharmacies.id, name: pharmacies.name })
      .from(pharmacies)
      .orderBy(asc(pharmacies.name)),
  ]);

  return (
    <PaymentsClient
      initialPayments={payments.map((p) => ({
        ...p,
        reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      }))}
      pharmacies={allPharmacies}
    />
  );
}
