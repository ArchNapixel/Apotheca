"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { cn, formatDateTime, formatPHP } from "@/lib/utils";
import { FieldErrors } from "@/lib/validation/auth";
import { PAYMENT_METHODS } from "@/lib/validation/admin";
import {
  Plus,
  CheckCircle2,
  XCircle,
  X,
  Loader2,
  AlertCircle,
} from "lucide-react";

export interface AdminPaymentRow {
  id: string;
  pharmacyId: string;
  pharmacyName: string;
  amount: string;
  paymentMethod: string;
  referenceNumber: string;
  monthsCovered: number;
  status: "pending" | "approved" | "rejected";
  notes: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export function PaymentsClient({
  initialPayments,
  pharmacies,
}: {
  initialPayments: AdminPaymentRow[];
  pharmacies: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [modalOpen, setModalOpen] = useState(false);

  // Manual payment fields
  const [pharmacyId, setPharmacyId] = useState(pharmacies[0]?.id ?? "");
  const [amount, setAmount] = useState("999");
  const [paymentMethod, setPaymentMethod] =
    useState<(typeof PAYMENT_METHODS)[number]>("gcash");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [monthsCovered, setMonthsCovered] = useState("1");
  const [notes, setNotes] = useState("");

  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const filtered = useMemo(
    () =>
      initialPayments.filter((p) => (filter === "all" ? true : p.status === filter)),
    [initialPayments, filter]
  );

  const handleReview = async (id: string, decision: "approved" | "rejected") => {
    let rejectNote: string | undefined;
    if (decision === "rejected") {
      const prompted = window.prompt("Enter reason for rejection (min 3 chars):");
      if (!prompted || prompted.trim().length < 3) return;
      rejectNote = prompted.trim();
    }
    setBusyId(id);
    try {
      await fetch(`/api/admin/payments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, notes: rejectNote }),
      });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError("");
    setFieldErrors({});
    try {
      const res = await fetch("/api/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pharmacyId,
          amount: Number(amount),
          paymentMethod,
          referenceNumber,
          monthsCovered: Number(monthsCovered),
          notes,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.fieldErrors) setFieldErrors(json.fieldErrors);
        setFormError(json.error || "Unable to record payment.");
        return;
      }
      setReferenceNumber("");
      setNotes("");
      setModalOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
        <button
          onClick={() => {
            setFormError("");
            setFieldErrors({});
            setModalOpen(true);
          }}
          disabled={pharmacies.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Record Payment
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-1.5">
        {(["all", "pending", "approved", "rejected"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={cn(
              "px-3.5 py-2 rounded-lg text-xs font-semibold capitalize",
              filter === tab
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3.5 px-5">Pharmacy</th>
              <th className="py-3.5 px-4">Method &amp; Ref #</th>
              <th className="py-3.5 px-4">Amount &amp; Term</th>
              <th className="py-3.5 px-4">Submitted</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-10 text-center text-xs text-slate-400"
                >
                  No payment records yet.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5">
                    <div className="font-bold text-slate-900">
                      {p.pharmacyName}
                    </div>
                    {p.notes && (
                      <div className="text-xs text-slate-500">{p.notes}</div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-semibold uppercase text-slate-700">
                      {p.paymentMethod.replace("_", " ")}
                    </div>
                    <div className="font-mono text-slate-500">
                      {p.referenceNumber}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-bold text-slate-900">
                      {formatPHP(Number(p.amount))}
                    </div>
                    <div className="text-slate-500">
                      {p.monthsCovered} month(s)
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-500">
                    {formatDateTime(p.createdAt)}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={cn(
                        "text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase",
                        p.status === "approved" &&
                          "bg-emerald-100 text-emerald-800",
                        p.status === "pending" && "bg-amber-100 text-amber-800",
                        p.status === "rejected" && "bg-red-100 text-red-700"
                      )}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {p.status === "pending" ? (
                      <div className="inline-flex gap-1.5">
                        <button
                          disabled={busyId === p.id}
                          onClick={() => handleReview(p.id, "approved")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          disabled={busyId === p.id}
                          onClick={() => handleReview(p.id, "rejected")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">
                        {p.reviewedBy ? `By ${p.reviewedBy}` : "Reviewed"}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Record Manual Payment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleManualSubmit}
            noValidate
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h2 className="text-base font-bold text-slate-900">
                Record Payment
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pharmacy *
                </label>
                <select
                  value={pharmacyId}
                  onChange={(e) => setPharmacyId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  {pharmacies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount (₱) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  {fieldErrors.amount && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.amount}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Months Covered *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="36"
                    required
                    value={monthsCovered}
                    onChange={(e) => setMonthsCovered(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Method *
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(
                        e.target.value as (typeof PAYMENT_METHODS)[number]
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="gcash">GCash</option>
                    <option value="maya">Maya</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reference # *
                  </label>
                  <input
                    required
                    maxLength={60}
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="GC-90284172"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  {fieldErrors.referenceNumber && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.referenceNumber}
                    </p>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notes (Optional)
                </label>
                <input
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Received via Messenger screenshot"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>

              {formError && (
                <div className="flex items-start gap-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Record &amp; Extend Plan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
