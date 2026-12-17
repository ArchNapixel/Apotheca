import { redirect } from "next/navigation";
import { count } from "drizzle-orm";
import { auth, isSuperAdminEmail } from "@/lib/auth/server";
import { db } from "@/db";
import { pharmacies, paymentProofs } from "@/db/schema";
import { SignOutButton } from "@/components/sign-out-button";
import { ShieldCheck, Building2, CreditCard } from "lucide-react";

export default async function SuperAdminHomePage() {
  const { data: session } = await auth.getSession();
  const user = session?.user;

  if (!user) {
    redirect("/");
  }

  if (!isSuperAdminEmail(user.email)) {
    redirect("/app");
  }

  const [{ totalPharmacies }] = await db
    .select({ totalPharmacies: count() })
    .from(pharmacies);

  const [{ totalProofs }] = await db
    .select({ totalProofs: count() })
    .from(paymentProofs);

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-slate-950 text-white border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="font-bold leading-tight">Apotheca Super Admin</div>
            <div className="text-xs text-slate-400">{user.email}</div>
          </div>
        </div>
        <SignOutButton className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs font-semibold" />
      </header>

      <main className="max-w-4xl mx-auto p-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Super Admin Control Center
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Connected live to your Neon Postgres database (zero dummy data).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
              <span>Registered Pharmacies</span>
              <Building2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-3xl font-bold text-slate-900">
              {totalPharmacies}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
              <span>Payment Proofs Submitted</span>
              <CreditCard className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-3xl font-bold text-slate-900">
              {totalProofs}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
