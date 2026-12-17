import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  paymentProofs,
  pharmacies,
  pharmacyMembers,
  plans,
  subscriptions,
} from "@/db/schema";
import { cn, formatDateShort, formatPHP } from "@/lib/utils";
import { PendingPaymentsWidget } from "@/components/admin/pending-payments-widget";
import {
  Coins,
  Wallet,
  Building2,
  Users,
  Clock,
  CalendarClock,
  Phone,
  ArrowRight,
} from "lucide-react";

export default async function SuperAdminDashboardPage() {
  const [allPharmacies, allSubs, allPlans, allMembers, allProofs] =
    await Promise.all([
      db.select().from(pharmacies).orderBy(desc(pharmacies.createdAt)),
      db.select().from(subscriptions),
      db.select().from(plans),
      db.select().from(pharmacyMembers),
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
          reviewedAt: paymentProofs.reviewedAt,
          createdAt: paymentProofs.createdAt,
        })
        .from(paymentProofs)
        .innerJoin(pharmacies, eq(paymentProofs.pharmacyId, pharmacies.id))
        .orderBy(desc(paymentProofs.createdAt)),
    ]);

  const planMap = new Map(allPlans.map((p) => [p.id, p]));
  const subMap = new Map(allSubs.map((s) => [s.pharmacyId, s]));

  // Active MRR
  const activeMrr = allSubs
    .filter((s) => s.status === "active")
    .reduce((sum, s) => {
      const plan = planMap.get(s.planId);
      return sum + (plan ? Number(plan.monthlyPrice) : 0);
    }, 0);

  // Collected This Month (Asia/Manila)
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const collectedThisMonth = allProofs
    .filter(
      (p) =>
        p.status === "approved" &&
        (p.reviewedAt ? p.reviewedAt >= monthStart : p.createdAt >= monthStart)
    )
    .reduce((sum, p) => sum + Number(p.amount), 0);

  // Pharmacy Status Counts
  const activeCount = allPharmacies.filter((p) => p.status === "active").length;
  const trialCount = allPharmacies.filter((p) => p.status === "trial").length;
  const pastDueCount = allPharmacies.filter((p) => p.status === "past_due").length;
  const suspendedCount = allPharmacies.filter((p) => p.status === "suspended").length;

  // Users
  const activeUsers = allMembers.filter((m) => m.isActive).length;
  const inactiveUsers = allMembers.length - activeUsers;

  // Pending Proofs
  const pendingProofs = allProofs.filter((p) => p.status === "pending");

  // Renewals Due within 7 days OR Past Due
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const watchlist = allPharmacies
    .map((ph) => {
      const sub = subMap.get(ph.id);
      return { ph, sub };
    })
    .filter(({ ph, sub }) => {
      if (ph.status === "past_due") return true;
      if (
        (ph.status === "active" || ph.status === "trial") &&
        sub?.currentPeriodEnd &&
        sub.currentPeriodEnd <= in7Days
      ) {
        return true;
      }
      return false;
    });

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <div className="flex items-center gap-2.5">
          <Link
            href="/admin/users"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs"
          >
            Users
          </Link>
          <Link
            href="/admin/pharmacies"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
          >
            Add Pharmacy
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* 6 Core KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>Active MRR</span>
            <Coins className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {formatPHP(activeMrr)}
          </div>
          <div className="text-xs text-emerald-700 font-semibold mt-1">
            {activeCount} active paying pharmac{activeCount === 1 ? "y" : "ies"}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>Collected This Month</span>
            <Wallet className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {formatPHP(collectedThisMonth)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Approved this month
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>Total Pharmacies</span>
            <Building2 className="w-4 h-4 text-slate-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {allPharmacies.length}
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2 text-[10px] font-semibold">
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
              {activeCount} Active
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
              {trialCount} Trial
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">
              {pastDueCount} Past Due
            </span>
            <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700">
              {suspendedCount} Suspended
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>Total Users</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {allMembers.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {activeUsers} active • {inactiveUsers} deactivated
          </div>
        </div>

        <Link
          href="/admin/payments"
          className="bg-white hover:border-amber-300 rounded-2xl border border-slate-200 p-5 shadow-xs transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>Pending Payment Proofs</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {pendingProofs.length}
          </div>
          <div className="text-xs text-amber-700 font-semibold mt-1">
            {pendingProofs.length > 0 ? "Review queue →" : "None pending"}
          </div>
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>Renewals Due (≤ 7 Days)</span>
            <CalendarClock className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {watchlist.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Trials &amp; past due
          </div>
        </div>
      </div>

      {/* Actionable 2-Column Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Verification Queue */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Pending Payments
            </h2>
            <Link
              href="/admin/payments"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              View all →
            </Link>
          </div>
          <PendingPaymentsWidget
            items={pendingProofs.slice(0, 5).map((p) => ({
              id: p.id,
              pharmacyName: p.pharmacyName,
              amount: p.amount,
              paymentMethod: p.paymentMethod,
              referenceNumber: p.referenceNumber,
              monthsCovered: p.monthsCovered,
              notes: p.notes,
              createdAt: p.createdAt.toISOString(),
            }))}
          />
        </div>

        {/* Renewals & Overdue Watchlist */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Renewals &amp; Overdue
            </h2>
            <Link
              href="/admin/pharmacies"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              View all →
            </Link>
          </div>
          {watchlist.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              No renewals due in the next 7 days.
            </div>
          ) : (
            <div className="space-y-2.5">
              {watchlist.map(({ ph, sub }) => (
                <div
                  key={ph.id}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {ph.name}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                      <span>{ph.ownerName}</span>
                      <span>•</span>
                      <Phone className="w-3 h-3" />
                      <span>{ph.phone || "No phone"}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={cn(
                        "inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase",
                        ph.status === "past_due"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-blue-100 text-blue-800"
                      )}
                    >
                      {ph.status.replace("_", " ")}
                    </span>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Due{" "}
                      {sub?.currentPeriodEnd
                        ? formatDateShort(sub.currentPeriodEnd.toISOString())
                        : "—"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recently Registered Pharmacies */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900">
            Recent Pharmacies
          </h2>
          <Link
            href="/admin/pharmacies"
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
          >
            View all →
          </Link>
        </div>

        {allPharmacies.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No pharmacies registered yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Pharmacy</th>
                  <th className="py-2.5 px-4">Owner</th>
                  <th className="py-2.5 px-4">Plan</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 pl-4 text-right">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {allPharmacies.slice(0, 6).map((ph) => {
                  const sub = subMap.get(ph.id);
                  const plan = sub ? planMap.get(sub.planId) : undefined;
                  return (
                    <tr key={ph.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-slate-900">
                          {ph.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {ph.address}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-medium text-slate-800">
                          {ph.ownerName}
                        </div>
                        <div className="text-slate-500">{ph.ownerEmail}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                        {plan?.name ?? "Unassigned"}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={cn(
                            "text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase",
                            ph.status === "active" &&
                              "bg-emerald-100 text-emerald-800",
                            ph.status === "trial" && "bg-blue-100 text-blue-800",
                            ph.status === "past_due" &&
                              "bg-amber-100 text-amber-800",
                            ph.status === "suspended" &&
                              "bg-red-100 text-red-700",
                            ph.status === "cancelled" &&
                              "bg-slate-200 text-slate-600"
                          )}
                        >
                          {ph.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-3 pl-4 text-right text-xs text-slate-600">
                        {sub?.currentPeriodEnd
                          ? formatDateShort(sub.currentPeriodEnd.toISOString())
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
