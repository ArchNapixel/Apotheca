"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cn, formatPHP } from "@/lib/utils";
import { apiClient } from "@/lib/api-client";
import { FieldErrors } from "@/lib/validation/auth";
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

export interface AdminPlanRow {
  id: string;
  name: string;
  monthlyPrice: string;
  maxStaff: number;
  maxBranches: number;
  featuresJson: string[] | null;
  isActive: boolean;
}

export function PlansClient({ initialPlans }: { initialPlans: AdminPlanRow[] }) {
  const router = useRouter();
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [monthlyPrice, setMonthlyPrice] = useState("999");
  const [maxStaff, setMaxStaff] = useState("3");
  const [maxBranches, setMaxBranches] = useState("1");
  const [featuresText, setFeaturesText] = useState(
    "POS Terminal\nFEFO Batch Inventory\nExpiry Alerts"
  );
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const openCreate = () => {
    setModalMode("create");
    setEditingId(null);
    setName("");
    setMonthlyPrice("1499");
    setMaxStaff("5");
    setMaxBranches("1");
    setFeaturesText("POS Terminal\nFEFO Batch Inventory\nExpiry Alerts");
    setIsActive(true);
    setFormError("");
    setFieldErrors({});
  };

  const openEdit = (p: AdminPlanRow) => {
    setModalMode("edit");
    setEditingId(p.id);
    setName(p.name);
    setMonthlyPrice(String(Number(p.monthlyPrice)));
    setMaxStaff(String(p.maxStaff));
    setMaxBranches(String(p.maxBranches));
    setFeaturesText((p.featuresJson ?? []).join("\n"));
    setIsActive(p.isActive);
    setFormError("");
    setFieldErrors({});
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError("");
    setFieldErrors({});
    try {
      const features = featuresText
        .split("\n")
        .map((f) => f.trim())
        .filter(Boolean);

      const url =
        modalMode === "edit" && editingId
          ? `/api/admin/plans/${editingId}`
          : "/api/admin/plans";
      const method = modalMode === "edit" ? "PATCH" : "POST";

      const res = await apiClient<{ error?: string; fieldErrors?: FieldErrors }>(
        url,
        {
          method,
          body: {
            name,
            monthlyPrice: Number(monthlyPrice),
            maxStaff: Number(maxStaff),
            maxBranches: Number(maxBranches),
            features,
            isActive,
          },
        }
      );
      if (!res.ok) {
        if (res.data.fieldErrors) setFieldErrors(res.data.fieldErrors);
        setFormError(res.data.error || "Unable to save plan.");
        return;
      }
      setModalMode(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this plan? (Blocked if assigned to any pharmacy.)"))
      return;
    const res = await apiClient<{ error?: string }>(`/api/admin/plans/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      alert(res.data.error || "Unable to delete plan.");
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Plans</h1>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          New Plan
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {initialPlans.map((p) => (
          <div
            key={p.id}
            className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between gap-5"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-lg font-bold text-slate-900">{p.name}</h2>
                <span
                  className={cn(
                    "text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full",
                    p.isActive
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  )}
                >
                  {p.isActive ? "Active" : "Inactive"}
                </span>
              </div>
              <div className="text-3xl font-bold text-slate-900">
                {formatPHP(Number(p.monthlyPrice))}
                <span className="text-xs font-normal text-slate-500"> /mo</span>
              </div>
              <div className="text-xs text-slate-500 mt-2">
                Up to <strong>{p.maxStaff}</strong> staff •{" "}
                <strong>{p.maxBranches}</strong> branch(es)
              </div>

              <ul className="mt-4 space-y-1.5 text-xs text-slate-600">
                {(p.featuresJson ?? []).map((feat, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => openEdit(p)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Plan
              </button>
              <button
                onClick={() => handleDelete(p.id)}
                className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700"
                title="Delete unused plan"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {modalMode && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            noValidate
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h2 className="text-base font-bold text-slate-900">
                {modalMode === "create" ? "Create Plan" : "Edit Plan"}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Plan Name *
                </label>
                <input
                  required
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Growth"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Price (₱/mo) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={monthlyPrice}
                    onChange={(e) => setMonthlyPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Max Staff *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    required
                    value={maxStaff}
                    onChange={(e) => setMaxStaff(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Branches *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={maxBranches}
                    onChange={(e) => setMaxBranches(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Included Features (one per line)
                </label>
                <textarea
                  rows={4}
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                Plan is active &amp; selectable
              </label>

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
                onClick={() => setModalMode(null)}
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
                Save Plan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
