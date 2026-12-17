import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { requireSuperAdminApi } from "@/lib/auth/require-admin";
import { db } from "@/db";
import { paymentProofs, pharmacies, subscriptions } from "@/db/schema";
import { manualPaymentSchema } from "@/lib/validation/admin";
import { extractFieldErrors } from "@/lib/validation/auth";

export async function GET() {
  const { response } = await requireSuperAdminApi();
  if (response) return response;

  const rows = await db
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
    .orderBy(desc(paymentProofs.createdAt));

  return NextResponse.json({ payments: rows });
}

export async function POST(request: Request) {
  const { user: adminUser, response } = await requireSuperAdminApi();
  if (response) return response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = manualPaymentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please fix the highlighted fields.",
        fieldErrors: extractFieldErrors(parsed.error),
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const [pharmacy] = await db
    .select()
    .from(pharmacies)
    .where(eq(pharmacies.id, data.pharmacyId))
    .limit(1);

  if (!pharmacy) {
    return NextResponse.json(
      {
        error: "Selected pharmacy not found.",
        fieldErrors: { pharmacyId: "Selected pharmacy not found." },
      },
      { status: 400 }
    );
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
      notes: data.notes || "Recorded manually by Super Admin",
      reviewedBy: adminUser.email,
      reviewedAt: now,
    })
    .returning();

  // Extend subscription & activate pharmacy
  if (sub) {
    const baseDate =
      sub.currentPeriodEnd > now ? new Date(sub.currentPeriodEnd) : new Date(now);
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

  return NextResponse.json({ payment: created }, { status: 201 });
}
