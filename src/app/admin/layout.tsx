import { count, eq } from "drizzle-orm";
import { requireSuperAdminPage } from "@/lib/auth/require-admin";
import { db } from "@/db";
import { paymentProofs } from "@/db/schema";
import { AdminShell } from "@/components/admin-shell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireSuperAdminPage();

  const [{ pendingCount }] = await db
    .select({ pendingCount: count() })
    .from(paymentProofs)
    .where(eq(paymentProofs.status, "pending"));

  return (
    <AdminShell
      userEmail={user.email}
      pendingPaymentsCount={pendingCount}
    >
      {children}
    </AdminShell>
  );
}
