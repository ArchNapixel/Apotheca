import { asc, count, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  paymentProofs,
  pharmacies,
  pharmacyMembers,
  plans,
  sales,
  subscriptions,
} from "../db/schema.js";
import type { z } from "zod";
import type {
  createAdminUserSchema,
  createPharmacySchema,
  manualPaymentSchema,
  planSchema,
  reviewPaymentSchema,
  updateAdminUserSchema,
  updatePharmacySchema,
  updatePlanSchema,
} from "../validation/admin.js";

export class HttpError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;
  constructor(status: number, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "pharmacy"}-${suffix}`;
}

// ============================================================
// DASHBOARD SUMMARY
// ============================================================

export async function getAdminDashboard() {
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

  const activeMrr = allSubs
    .filter((s) => s.status === "active")
    .reduce((sum, s) => {
      const plan = planMap.get(s.planId);
      return sum + (plan ? Number(plan.monthlyPrice) : 0);
    }, 0);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const collectedThisMonth = allProofs
    .filter(
      (p) =>
        p.status === "approved" &&
        (p.reviewedAt ? p.reviewedAt >= monthStart : p.createdAt >= monthStart)
    )
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const counts = {
    totalPharmacies: allPharmacies.length,
    activePharmacies: allPharmacies.filter((p) => p.status === "active").length,
    trialPharmacies: allPharmacies.filter((p) => p.status === "trial").length,
    pastDuePharmacies: allPharmacies.filter((p) => p.status === "past_due").length,
    suspendedPharmacies: allPharmacies.filter((p) => p.status === "suspended").length,
    totalUsers: allMembers.length,
    activeUsers: allMembers.filter((m) => m.isActive).length,
    inactiveUsers: allMembers.filter((m) => !m.isActive).length,
  };

  const pendingProofs = allProofs
    .filter((p) => p.status === "pending")
    .map((p) => ({
      id: p.id,
      pharmacyName: p.pharmacyName,
      amount: p.amount,
      paymentMethod: p.paymentMethod,
      referenceNumber: p.referenceNumber,
      monthsCovered: p.monthsCovered,
      notes: p.notes,
      createdAt: p.createdAt.toISOString(),
    }));

  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const watchlist = allPharmacies
    .map((ph) => ({ ph, sub: subMap.get(ph.id) }))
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
    })
    .map(({ ph, sub }) => ({
      id: ph.id,
      name: ph.name,
      ownerName: ph.ownerName,
      phone: ph.phone,
      status: ph.status,
      currentPeriodEnd: sub?.currentPeriodEnd
        ? sub.currentPeriodEnd.toISOString()
        : null,
    }));

  const recentPharmacies = allPharmacies.slice(0, 6).map((ph) => {
    const sub = subMap.get(ph.id);
    const plan = sub ? planMap.get(sub.planId) : undefined;
    return {
      id: ph.id,
      name: ph.name,
      address: ph.address,
      ownerName: ph.ownerName,
      ownerEmail: ph.ownerEmail,
      planName: plan?.name ?? "Unassigned",
      status: ph.status,
      currentPeriodEnd: sub?.currentPeriodEnd
        ? sub.currentPeriodEnd.toISOString()
        : null,
    };
  });

  return {
    kpis: {
      activeMrr,
      collectedThisMonth,
      ...counts,
      pendingPaymentsCount: pendingProofs.length,
      renewalsDueCount: watchlist.length,
    },
    pendingProofs: pendingProofs.slice(0, 5),
    watchlist,
    recentPharmacies,
  };
}

// ============================================================
// PHARMACIES CRUD
// ============================================================

export async function listPharmacies() {
  const [allPharmacies, allSubs, allPlans, allMembers] = await Promise.all([
    db.select().from(pharmacies).orderBy(desc(pharmacies.createdAt)),
    db.select().from(subscriptions),
    db.select().from(plans).orderBy(asc(plans.monthlyPrice)),
    db.select().from(pharmacyMembers),
  ]);

  const planMap = new Map(allPlans.map((p) => [p.id, p]));
  const subMap = new Map(allSubs.map((s) => [s.pharmacyId, s]));

  const rows = allPharmacies.map((ph) => {
    const sub = subMap.get(ph.id);
    const plan = sub ? planMap.get(sub.planId) : undefined;
    const staffCount = allMembers.filter(
      (m) => m.pharmacyId === ph.id && m.isActive
    ).length;

    return {
      id: ph.id,
      name: ph.name,
      address: ph.address,
      city: ph.city,
      phone: ph.phone,
      tin: ph.tin,
      ownerName: ph.ownerName,
      ownerEmail: ph.ownerEmail,
      status: ph.status,
      planId: plan?.id ?? null,
      planName: plan?.name ?? "Unassigned",
      monthlyPrice: plan ? Number(plan.monthlyPrice) : 0,
      currentPeriodEnd: sub?.currentPeriodEnd
        ? sub.currentPeriodEnd.toISOString()
        : null,
      staffCount,
    };
  });

  return {
    pharmacies: rows,
    plans: allPlans.map((p) => ({
      id: p.id,
      name: p.name,
      monthlyPrice: p.monthlyPrice,
    })),
  };
}

export async function createPharmacy(
  data: z.infer<typeof createPharmacySchema>
) {
  const [plan] = await db
    .select()
    .from(plans)
    .where(eq(plans.id, data.planId))
    .limit(1);

  if (!plan) {
    throw new HttpError(400, "Selected plan does not exist.", {
      planId: "Selected plan does not exist.",
    });
  }

  const [created] = await db
    .insert(pharmacies)
    .values({
      name: data.name,
      slug: slugify(data.name),
      address: data.address,
      city: data.city,
      phone: data.phone,
      tin: data.tin || null,
      ownerName: data.ownerName,
      ownerEmail: data.ownerEmail,
      status: data.status,
    })
    .returning();

  const periodEnd = new Date(`${data.currentPeriodEnd}T23:59:59+08:00`);

  await db.insert(subscriptions).values({
    pharmacyId: created.id,
    planId: plan.id,
    status: data.status,
    trialEndsAt: data.status === "trial" ? periodEnd : null,
    currentPeriodStart: new Date(),
    currentPeriodEnd: periodEnd,
    gracePeriodDays: 5,
  });

  return created;
}

export async function updatePharmacy(
  id: string,
  data: z.infer<typeof updatePharmacySchema>
) {
  const [existing] = await db
    .select()
    .from(pharmacies)
    .where(eq(pharmacies.id, id))
    .limit(1);

  if (!existing) {
    throw new HttpError(404, "Pharmacy not found.");
  }

  const patch: Partial<typeof pharmacies.$inferInsert> = {};
  if (data.name !== undefined) patch.name = data.name;
  if (data.address !== undefined) patch.address = data.address;
  if (data.city !== undefined) patch.city = data.city;
  if (data.phone !== undefined) patch.phone = data.phone;
  if (data.tin !== undefined) patch.tin = data.tin || null;
  if (data.ownerName !== undefined) patch.ownerName = data.ownerName;
  if (data.ownerEmail !== undefined) patch.ownerEmail = data.ownerEmail;
  if (data.status !== undefined) patch.status = data.status;

  if (Object.keys(patch).length > 0) {
    await db.update(pharmacies).set(patch).where(eq(pharmacies.id, id));
  }

  if (
    data.status !== undefined ||
    data.planId !== undefined ||
    data.currentPeriodEnd !== undefined
  ) {
    if (data.planId) {
      const [plan] = await db
        .select()
        .from(plans)
        .where(eq(plans.id, data.planId))
        .limit(1);
      if (!plan) throw new HttpError(400, "Selected plan not found.");
    }

    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.pharmacyId, id))
      .limit(1);

    if (sub) {
      const subPatch: Partial<typeof subscriptions.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (data.status !== undefined) subPatch.status = data.status;
      if (data.planId !== undefined) subPatch.planId = data.planId;
      if (data.currentPeriodEnd !== undefined) {
        subPatch.currentPeriodEnd = new Date(
          `${data.currentPeriodEnd}T23:59:59+08:00`
        );
      }
      await db
        .update(subscriptions)
        .set(subPatch)
        .where(eq(subscriptions.id, sub.id));
    }
  }
}

export async function deletePharmacy(id: string) {
  const [{ saleCount }] = await db
    .select({ saleCount: count() })
    .from(sales)
    .where(eq(sales.pharmacyId, id));

  if (saleCount > 0) {
    throw new HttpError(
      409,
      "Cannot permanently delete a pharmacy with recorded sales. Set status to Cancelled instead."
    );
  }

  const deleted = await db
    .delete(pharmacies)
    .where(eq(pharmacies.id, id))
    .returning({ id: pharmacies.id });

  if (deleted.length === 0) {
    throw new HttpError(404, "Pharmacy not found.");
  }
}

// ============================================================
// USERS CRUD
// ============================================================

export async function listUsers() {
  const [users, allPharmacies] = await Promise.all([
    db
      .select({
        id: pharmacyMembers.id,
        userId: pharmacyMembers.userId,
        fullName: pharmacyMembers.fullName,
        email: pharmacyMembers.email,
        role: pharmacyMembers.role,
        isActive: pharmacyMembers.isActive,
        createdAt: pharmacyMembers.createdAt,
        pharmacyId: pharmacyMembers.pharmacyId,
        pharmacyName: pharmacies.name,
      })
      .from(pharmacyMembers)
      .innerJoin(pharmacies, eq(pharmacyMembers.pharmacyId, pharmacies.id))
      .orderBy(desc(pharmacyMembers.createdAt)),
    db
      .select({ id: pharmacies.id, name: pharmacies.name })
      .from(pharmacies)
      .orderBy(asc(pharmacies.name)),
  ]);

  return {
    users: users.map((u) => ({
      ...u,
      createdAt: u.createdAt.toISOString(),
    })),
    pharmacies: allPharmacies,
  };
}

export async function createUser(
  data: z.infer<typeof createAdminUserSchema>,
  origin: string
) {
  const [pharmacy] = await db
    .select({ id: pharmacies.id })
    .from(pharmacies)
    .where(eq(pharmacies.id, data.pharmacyId))
    .limit(1);

  if (!pharmacy) {
    throw new HttpError(400, "Selected pharmacy does not exist.", {
      pharmacyId: "Selected pharmacy does not exist.",
    });
  }

  const existing = await db
    .select({ id: pharmacyMembers.id })
    .from(pharmacyMembers)
    .where(eq(pharmacyMembers.email, data.email))
    .limit(1);

  if (existing.length > 0) {
    throw new HttpError(409, "A user with this email is already registered.", {
      email: "This email is already assigned to a pharmacy.",
    });
  }

  const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!authBaseUrl) {
    throw new HttpError(500, "NEON_AUTH_BASE_URL is not configured.");
  }

  const signUpRes = await fetch(`${authBaseUrl}/sign-up/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
    },
    body: JSON.stringify({
      email: data.email,
      password: data.password,
      name: data.fullName,
    }),
  });

  const signUpJson = (await signUpRes.json().catch(() => ({}))) as {
    user?: { id?: string };
    message?: string;
    error?: string;
  };
  if (!signUpRes.ok || !signUpJson?.user?.id) {
    const msg =
      signUpJson?.message ||
      signUpJson?.error ||
      "Unable to create user in Neon Auth.";
    throw new HttpError(
      signUpRes.status === 422 ? 409 : 400,
      msg,
      msg.toLowerCase().includes("exist")
        ? { email: "An account with this email already exists." }
        : undefined
    );
  }

  const [created] = await db
    .insert(pharmacyMembers)
    .values({
      pharmacyId: data.pharmacyId,
      userId: signUpJson.user.id,
      fullName: data.fullName,
      email: data.email,
      role: data.role,
      isActive: true,
    })
    .returning();

  return created;
}

export async function updateUser(
  id: string,
  data: z.infer<typeof updateAdminUserSchema>
) {
  if (data.pharmacyId) {
    const [pharmacy] = await db
      .select({ id: pharmacies.id })
      .from(pharmacies)
      .where(eq(pharmacies.id, data.pharmacyId))
      .limit(1);
    if (!pharmacy) throw new HttpError(400, "Selected pharmacy not found.");
  }

  const patch: Partial<typeof pharmacyMembers.$inferInsert> = {};
  if (data.fullName !== undefined) patch.fullName = data.fullName;
  if (data.pharmacyId !== undefined) patch.pharmacyId = data.pharmacyId;
  if (data.role !== undefined) patch.role = data.role;
  if (data.isActive !== undefined) patch.isActive = data.isActive;

  const updated = await db
    .update(pharmacyMembers)
    .set(patch)
    .where(eq(pharmacyMembers.id, id))
    .returning();

  if (updated.length === 0) {
    throw new HttpError(404, "User not found.");
  }
  return updated[0];
}

export async function deleteUser(id: string, adminEmail: string) {
  const [target] = await db
    .select()
    .from(pharmacyMembers)
    .where(eq(pharmacyMembers.id, id))
    .limit(1);

  if (!target) throw new HttpError(404, "User not found.");
  if (target.email.toLowerCase() === adminEmail.toLowerCase()) {
    throw new HttpError(400, "You cannot delete your own Super Admin account.");
  }

  await db.delete(pharmacyMembers).where(eq(pharmacyMembers.id, id));
}

// ============================================================
// PAYMENTS CRUD & REVIEW
// ============================================================

export async function listPayments() {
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

  return {
    payments: payments.map((p) => ({
      ...p,
      reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
    })),
    pharmacies: allPharmacies,
  };
}

export async function recordManualPayment(
  data: z.infer<typeof manualPaymentSchema>,
  adminEmail: string
) {
  const [pharmacy] = await db
    .select()
    .from(pharmacies)
    .where(eq(pharmacies.id, data.pharmacyId))
    .limit(1);

  if (!pharmacy) {
    throw new HttpError(400, "Selected pharmacy not found.", {
      pharmacyId: "Selected pharmacy not found.",
    });
  }

  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.pharmacyId, data.pharmacyId))
    .limit(1);

  const now = new Date();
  const [created] = await db
    .insert(paymentProofs)
    .values({
      pharmacyId: data.pharmacyId,
      subscriptionId: sub?.id ?? null,
      amount: data.amount.toFixed(2),
      paymentMethod: data.paymentMethod,
      referenceNumber: data.referenceNumber,
      monthsCovered: data.monthsCovered,
      status: "approved",
      notes: data.notes || "Recorded manually",
      reviewedBy: adminEmail,
      reviewedAt: now,
    })
    .returning();

  if (sub) {
    const baseDate =
      sub.currentPeriodEnd > now
        ? new Date(sub.currentPeriodEnd)
        : new Date(now);
    baseDate.setDate(baseDate.getDate() + 30 * data.monthsCovered);

    await db
      .update(subscriptions)
      .set({
        status: "active",
        currentPeriodEnd: baseDate,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, sub.id));
  }

  await db
    .update(pharmacies)
    .set({ status: "active" })
    .where(eq(pharmacies.id, data.pharmacyId));

  return created;
}

export async function reviewPayment(
  id: string,
  data: z.infer<typeof reviewPaymentSchema>,
  adminEmail: string
) {
  const [proof] = await db
    .select()
    .from(paymentProofs)
    .where(eq(paymentProofs.id, id))
    .limit(1);

  if (!proof) throw new HttpError(404, "Payment proof not found.");
  if (proof.status !== "pending") {
    throw new HttpError(409, "This payment proof has already been reviewed.");
  }

  const now = new Date();
  await db
    .update(paymentProofs)
    .set({
      status: data.decision,
      notes: data.notes || proof.notes,
      reviewedBy: adminEmail,
      reviewedAt: now,
    })
    .where(eq(paymentProofs.id, id));

  if (data.decision === "approved") {
    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.pharmacyId, proof.pharmacyId))
      .limit(1);

    if (sub) {
      const baseDate =
        sub.currentPeriodEnd > now
          ? new Date(sub.currentPeriodEnd)
          : new Date(now);
      baseDate.setDate(baseDate.getDate() + 30 * proof.monthsCovered);

      await db
        .update(subscriptions)
        .set({
          status: "active",
          currentPeriodEnd: baseDate,
          updatedAt: now,
        })
        .where(eq(subscriptions.id, sub.id));
    }

    await db
      .update(pharmacies)
      .set({ status: "active" })
      .where(eq(pharmacies.id, proof.pharmacyId));
  }
}

// ============================================================
// PLANS CRUD
// ============================================================

export async function listPlans() {
  const rows = await db.select().from(plans).orderBy(asc(plans.monthlyPrice));
  return { plans: rows };
}

export async function createPlan(data: z.infer<typeof planSchema>) {
  const [created] = await db
    .insert(plans)
    .values({
      name: data.name,
      monthlyPrice: data.monthlyPrice.toFixed(2),
      maxStaff: data.maxStaff,
      maxBranches: data.maxBranches,
      featuresJson: data.features,
      isActive: data.isActive,
    })
    .returning();
  return created;
}

export async function updatePlan(
  id: string,
  data: z.infer<typeof updatePlanSchema>
) {
  const patch: Partial<typeof plans.$inferInsert> = {};
  if (data.name !== undefined) patch.name = data.name;
  if (data.monthlyPrice !== undefined)
    patch.monthlyPrice = data.monthlyPrice.toFixed(2);
  if (data.maxStaff !== undefined) patch.maxStaff = data.maxStaff;
  if (data.maxBranches !== undefined) patch.maxBranches = data.maxBranches;
  if (data.features !== undefined) patch.featuresJson = data.features;
  if (data.isActive !== undefined) patch.isActive = data.isActive;

  const updated = await db
    .update(plans)
    .set(patch)
    .where(eq(plans.id, id))
    .returning();

  if (updated.length === 0) throw new HttpError(404, "Plan not found.");
  return updated[0];
}

export async function deletePlan(id: string) {
  const [{ usedCount }] = await db
    .select({ usedCount: count() })
    .from(subscriptions)
    .where(eq(subscriptions.planId, id));

  if (usedCount > 0) {
    throw new HttpError(
      409,
      "Cannot delete a plan currently assigned to pharmacies. Deactivate it instead."
    );
  }

  const deleted = await db
    .delete(plans)
    .where(eq(plans.id, id))
    .returning({ id: plans.id });

  if (deleted.length === 0) throw new HttpError(404, "Plan not found.");
}
