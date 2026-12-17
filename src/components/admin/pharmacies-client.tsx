"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { cn, formatDateShort, formatPHP } from "@/lib/utils";
import { AUTH_LIMITS, FieldErrors } from "@/lib/validation/auth";
import { SUBSCRIPTION_STATUSES } from "@/lib/validation/admin";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Loader2,
  AlertCircle,
} from "lucide-react";

export interface AdminPharmacyRow {
  id: string;
  name: string;
  address: string;
  city: string;
  phone: string;
  tin: string | null;
  ownerName: string;
  ownerEmail: string;
  status: (typeof SUBSCRIPTION_STATUSES)[number];
  planId: string | null;
  planName: string;
  monthlyPrice: number;
  currentPeriodEnd: string | null;
  staffCount: number;
}

export interface PlanOption {
  id: string;
  name: string;
  monthlyPrice: string;
}

function defaultPeriodEnd(days = 14) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function PharmaciesClient({
  initialPharmacies,
  plans,
}: {
  initialPharmacies: AdminPharmacyRow[];
  plans: PlanOption[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modal state
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminPharmacyRow | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Davao City");
  const [phone, setPhone] = useState("");
  const [tin, setTin] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [status, setStatus] = useState<(typeof SUBSCRIPTION_STATUSES)[number]>("trial");
  const [currentPeriodEnd, setCurrentPeriodEnd] = useState(defaultPeriodEnd(14));

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialPharmacies.filter((ph) => {
      if (statusFilter !== "all" && ph.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ph.name.toLowerCase().includes(q) ||
        ph.ownerName.toLowerCase().includes(q) ||
        ph.ownerEmail.toLowerCase().includes(q) ||
        ph.phone.toLowerCase().includes(q)
      );
    });
  }, [initialPharmacies, search, statusFilter]);

  const openCreate = () => {
    setModalMode("create");
    setEditingId(null);
    setName("");
    setAddress("");
    setCity("Davao City");
    setPhone("");
    setTin("");
    setOwnerName("");
    setOwnerEmail("");
    setPlanId(plans[0]?.id ?? "");
    setStatus("trial");
    setCurrentPeriodEnd(defaultPeriodEnd(14));
    setFormError("");
    setFieldErrors({});
  };

  const openEdit = (ph: AdminPharmacyRow) => {
    setModalMode("edit");
    setEditingId(ph.id);
    setName(ph.name);
    setAddress(ph.address);
    setCity(ph.city);
    setPhone(ph.phone);
    setTin(ph.tin ?? "");
    setOwnerName(ph.ownerName);
    setOwnerEmail(ph.ownerEmail);
    setPlanId(ph.planId ?? plans[0]?.id ?? "");
    setStatus(ph.status);
    setCurrentPeriodEnd(
      ph.currentPeriodEnd ? ph.currentPeriodEnd.slice(0, 10) : defaultPeriodEnd(30)
    );
    setFormError("");
    setFieldErrors({});
  };

  const extendDays = (days: number) => {
    const base = currentPeriodEnd
      ? new Date(`${currentPeriodEnd}T00:00:00`)
      : new Date();
    const now = new Date();
    const start = base > now ? base : now;
    start.setDate(start.getDate() + days);
    setCurrentPeriodEnd(start.toISOString().slice(0, 10));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError("");
    setFieldErrors({});

    try {
      const payload = {
        name,
        address,
        city,
        phone,
        tin,
        ownerName,
        ownerEmail,
        planId,
        status,
        currentPeriodEnd,
      };

      const url =
        modalMode === "edit" && editingId
          ? `/api/admin/pharmacies/${editingId}`
          : "/api/admin/pharmacies";
      const method = modalMode === "edit" ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.fieldErrors) setFieldErrors(json.fieldErrors);
        setFormError(json.error || "Unable to save pharmacy.");
        return;
      }

      setModalMode(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || saving) return;
    setSaving(true);
    setFormError("");
    try {
      const res = await fetch(`/api/admin/pharmacies/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(json.error || "Unable to delete pharmacy.");
        return;
      }
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Pharmacies</h1>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Add Pharmacy
        </button>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            maxLength={100}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search pharmacy, owner, email, or phone..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:border-emerald-500"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["all", ...SUBSCRIPTION_STATUSES].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors",
                statusFilter === st
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
            >
              {st.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3.5 px-5">Pharmacy &amp; Location</th>
              <th className="py-3.5 px-4">Owner Contact</th>
              <th className="py-3.5 px-4">Plan &amp; Staff</th>
              <th className="py-3.5 px-4">Status &amp; Due Date</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="py-10 text-center text-xs text-slate-400"
                >
                  No pharmacies match your filter.
                </td>
              </tr>
            ) : (
              filtered.map((ph) => (
                <tr key={ph.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5">
                    <div className="font-bold text-slate-900">{ph.name}</div>
                    <div className="text-xs text-slate-500">
                      {ph.address}, {ph.city}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-semibold text-slate-800">
                      {ph.ownerName}
                    </div>
                    <div className="text-slate-500">
                      {ph.ownerEmail} • {ph.phone || "No phone"}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-bold text-slate-900">
                      {ph.planName}{" "}
                      <span className="font-normal text-slate-500">
                        ({formatPHP(ph.monthlyPrice)}/mo)
                      </span>
                    </div>
                    <div className="text-slate-500">
                      {ph.staffCount} active staff
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <span
                      className={cn(
                        "inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase",
                        ph.status === "active" &&
                          "bg-emerald-100 text-emerald-800",
                        ph.status === "trial" && "bg-blue-100 text-blue-800",
                        ph.status === "past_due" &&
                          "bg-amber-100 text-amber-800",
                        ph.status === "suspended" && "bg-red-100 text-red-700",
                        ph.status === "cancelled" &&
                          "bg-slate-200 text-slate-600"
                      )}
                    >
                      {ph.status.replace("_", " ")}
                    </span>
                    <div className="text-slate-500 mt-1">
                      Due{" "}
                      {ph.currentPeriodEnd
                        ? formatDateShort(ph.currentPeriodEnd)
                        : "—"}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right space-x-1.5">
                    <button
                      onClick={() => openEdit(ph)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      onClick={() => {
                        setFormError("");
                        setDeleteTarget(ph);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            noValidate
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h2 className="text-base font-bold text-slate-900">
                {modalMode === "create" ? "Add Pharmacy" : "Edit Pharmacy"}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pharmacy Name *
                  </label>
                  <input
                    required
                    maxLength={AUTH_LIMITS.pharmacyNameMax}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Bajada Care Pharmacy"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  {fieldErrors.name && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PH Mobile Number *
                  </label>
                  <input
                    required
                    maxLength={AUTH_LIMITS.phoneInputMax}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0917-123-4567"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  {fieldErrors.phone && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Street Address *
                  </label>
                  <input
                    required
                    maxLength={AUTH_LIMITS.addressMax}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="J.P. Laurel Ave, Bajada"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  {fieldErrors.address && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.address}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    City *
                  </label>
                  <input
                    required
                    maxLength={60}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Owner Full Name *
                  </label>
                  <input
                    required
                    maxLength={AUTH_LIMITS.fullNameMax}
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  {fieldErrors.ownerName && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.ownerName}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Owner Email *
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={AUTH_LIMITS.emailMax}
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  {fieldErrors.ownerEmail && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.ownerEmail}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Plan *
                  </label>
                  <select
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatPHP(Number(p.monthlyPrice))})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status *
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(
                        e.target.value as (typeof SUBSCRIPTION_STATUSES)[number]
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    {SUBSCRIPTION_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace("_", " ").toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    TIN (Optional / BIR)
                  </label>
                  <input
                    maxLength={30}
                    value={tin}
                    onChange={(e) => setTin(e.target.value)}
                    placeholder="000-000-000-000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Subscription Period End *
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => extendDays(30)}
                      className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    >
                      +30 days
                    </button>
                    <button
                      type="button"
                      onClick={() => extendDays(365)}
                      className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100"
                    >
                      +1 year
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  required
                  value={currentPeriodEnd}
                  onChange={(e) => setCurrentPeriodEnd(e.target.value)}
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
                {modalMode === "create" ? "Create Pharmacy" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-red-50">
              <h2 className="text-base font-bold text-red-900">
                Delete {deleteTarget.name}?
              </h2>
            </div>
            <div className="p-6 space-y-3 text-xs text-slate-600">
              <p>
                This permanently removes the pharmacy, its subscription, and its
                staff assignments. Pharmacies with recorded sales cannot be
                deleted (set status to Cancelled instead).
              </p>
              {formError && (
                <div className="text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 font-medium">
                  {formError}
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-2 bg-slate-50">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                onClick={handleDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete Pharmacy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
