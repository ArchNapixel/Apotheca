"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDateTime, formatPHP } from "@/lib/utils";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";

export interface PendingProofItem {
  id: string;
  pharmacyName: string;
  amount: string;
  paymentMethod: string;
  referenceNumber: string;
  monthsCovered: number;
  notes: string | null;
  createdAt: string;
}

export function PendingPaymentsWidget({
  items,
}: {
  items: PendingProofItem[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [error, setError] = useState("");

  const handleDecision = async (
    id: string,
    decision: "approved" | "rejected",
    notes?: string
  ) => {
    setError("");
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/payments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, notes }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Unable to update payment proof.");
        return;
      }
      setRejectId(null);
      setRejectNote("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  if (items.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
        No pending payments.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </div>
      )}
      {items.map((p) => (
        <div
          key={p.id}
          className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-900">
                {p.pharmacyName}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {p.paymentMethod.replace("_", " ").toUpperCase()} • Ref:{" "}
                <span className="font-mono font-semibold">
                  {p.referenceNumber}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Submitted {formatDateTime(p.createdAt)}
                {p.notes ? ` • "${p.notes}"` : ""}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-base font-bold text-emerald-700">
                {formatPHP(Number(p.amount))}
              </div>
              <div className="text-[11px] text-slate-500">
                +{p.monthsCovered * 30} days
              </div>
            </div>
          </div>

          {rejectId === p.id ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={300}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Reason for rejection (e.g., Ref # not found)"
                className="flex-1 px-3 py-1.5 text-xs bg-white border border-red-200 rounded-lg focus:outline-none"
              />
              <button
                disabled={busyId === p.id || rejectNote.trim().length < 3}
                onClick={() => handleDecision(p.id, "rejected", rejectNote)}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                Confirm
              </button>
              <button
                onClick={() => {
                  setRejectId(null);
                  setRejectNote("");
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-600"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                disabled={busyId === p.id}
                onClick={() => handleDecision(p.id, "approved")}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {busyId === p.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                Approve &amp; Extend {p.monthsCovered * 30}d
              </button>
              <button
                disabled={busyId === p.id}
                onClick={() => setRejectId(p.id)}
                className="px-3.5 py-2 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1"
              >
                <XCircle className="w-3.5 h-3.5" />
                Reject
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
