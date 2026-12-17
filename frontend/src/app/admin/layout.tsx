import { redirect } from "next/navigation";
import { auth, isSuperAdminEmail } from "@/lib/auth/server";
import { apiServer } from "@/lib/api-server";
import { AdminShell } from "@/components/admin-shell";

interface DashboardBadge {
  kpis?: { pendingPaymentsCount?: number };
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = await auth.getSession();
  const user = session?.user;

  if (!user) redirect("/");
  if (!isSuperAdminEmail(user.email)) redirect("/app");

  const { data } = await apiServer<DashboardBadge>("/api/admin/dashboard");
  const pendingCount = data?.kpis?.pendingPaymentsCount ?? 0;

  return (
    <AdminShell
      userEmail={user.email}
      pendingPaymentsCount={pendingCount}
    >
      {children}
    </AdminShell>
  );
}
