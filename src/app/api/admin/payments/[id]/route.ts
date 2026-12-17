import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireSuperAdminApi } from "@/lib/auth/require-admin";
import { db } from "@/db";
import { paymentProofs, pharmacies, subscriptions } from "@/db/schema";
import { reviewPaymentSchema } from "@/lib/validation/admin";
import { extractFieldErrors } from "@/lib/validation/auth";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: adminUser, response } = await requireSuperAdminApi();
  if (response) return response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid payment ID." }, { status: 400 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = reviewPaymentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please provide a valid decision.",
        fieldErrors: extractFieldErrors(parsed.error),
      },
      { status: 400 }
    );
  }

  const [proof] = await db
    .select()
    .from(paymentProofs)
    .where(eq(paymentProofs.id, id))
    .limit(1);

  if (!proof) {
    return NextResponse.json(
      { error: "Payment proof not found." },
      { status: 404 }
    );
  }
  if (proof.status !== "pending") {
    return NextResponse.json(
      { error: "This payment proof has already been reviewed." },
      { status: 409 }
    );
  }

  const now = new Date();
  await db
    .update(paymentProofs)
    .set({
      status: parsed.data.decision,
      notes: parsed.data.notes || proof.notes,
      reviewedBy: adminUser.email,
      reviewedAt: now,
    })
    .where(eq(paymentProofs.id, id));

  if (parsed.data.decision === "approved") {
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

  return NextResponse.json({ ok: true });
}
