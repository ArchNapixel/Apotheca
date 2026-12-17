import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth, isSuperAdminEmail } from "@/lib/auth/server";
import { db } from "@/db";
import { pharmacies, pharmacyMembers } from "@/db/schema";
import { SignOutButton } from "@/components/sign-out-button";
import { Pill, CheckCircle2, ShieldCheck } from "lucide-react";
import Link from "next/link";

export default async function PharmacyAppHomePage() {
  const { data: session } = await auth.getSession();
  const user = session?.user;

  if (!user) {
    redirect("/");
  }

  const membership = await db
    .select({
      role: pharmacyMembers.role,
      pharmacyName: pharmacies.name,
      pharmacyStatus: pharmacies.status,
      city: pharmacies.city,
    })
    .from(pharmacyMembers)
    .innerJoin(pharmacies, eq(pharmacyMembers.pharmacyId, pharmacies.id))
    .where(eq(pharmacyMembers.userId, user.id))
    .limit(1);

  const member = membership[0];
  const isAdmin = isSuperAdminEmail(user.email);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center">
            <Pill className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-slate-900 leading-tight">
              {member?.pharmacyName ?? "Apotheca Pharmacy"}
            </div>
            <div className="text-xs text-slate-500">
              Signed in as {user.name || user.email}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Super Admin
            </Link>
          )}
          <SignOutButton />
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-8">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-xs space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Authenticated via Neon Auth
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome to {member?.pharmacyName ?? "Apotheca"}
          </h1>
          <p className="text-sm text-slate-600">
            Your real Neon Postgres account and session are active. We are ready
            to build your Pharmacy Dashboard, Products, FEFO Inventory, and POS
            modules next.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Account Email</div>
              <div className="font-semibold text-slate-900 mt-0.5 truncate">
                {user.email}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Role</div>
              <div className="font-semibold text-slate-900 mt-0.5 uppercase">
                {member?.role ?? (isAdmin ? "Super Admin" : "Owner")}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-slate-500">Subscription Status</div>
              <div className="font-semibold text-emerald-700 mt-0.5 uppercase">
                {member?.pharmacyStatus ?? "Active"}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
