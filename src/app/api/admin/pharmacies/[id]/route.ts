import { NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { requireSuperAdminApi } from "@/lib/auth/require-admin";
import { db } from "@/db";
import { pharmacies, plans, sales, subscriptions } from "@/db/schema";
import { updatePharmacySchema } from "@/lib/validation/admin";
import { extractFieldErrors } from "@/lib/validation/auth";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { response } = await requireSuperAdminApi();
  if (response) return response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid pharmacy ID." }, { status: 400 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updatePharmacySchema.safeParse(rawBody);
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
  const [existing] = await db
    .select()
    .from(pharmacies)
    .where(eq(pharmacies.id, id))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "Pharmacy not found." }, { status: 404 });
  }

  const pharmacyPatch: Partial<typeof pharmacies.$inferInsert> = {};
  if (data.name !== undefined) pharmacyPatch.name = data.name;
  if (data.address !== undefined) pharmacyPatch.address = data.address;
  if (data.city !== undefined) pharmacyPatch.city = data.city;
  if (data.phone !== undefined) pharmacyPatch.phone = data.phone;
  if (data.tin !== undefined) pharmacyPatch.tin = data.tin || null;
  if (data.ownerName !== undefined) pharmacyPatch.ownerName = data.ownerName;
  if (data.ownerEmail !== undefined) pharmacyPatch.ownerEmail = data.ownerEmail;
  if (data.status !== undefined) pharmacyPatch.status = data.status;

  if (Object.keys(pharmacyPatch).length > 0) {
    await db
      .update(pharmacies)
      .set(pharmacyPatch)
      .where(eq(pharmacies.id, id));
  }

  // Update subscription if status, planId, or currentPeriodEnd changed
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
      if (!plan) {
        return NextResponse.json(
          { error: "Selected plan not found." },
          { status: 400 }
        );
      }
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

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { response } = await requireSuperAdminApi();
  if (response) return response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid pharmacy ID." }, { status: 400 });
  }

  const [{ saleCount }] = await db
    .select({ saleCount: count() })
    .from(sales)
    .where(eq(sales.pharmacyId, id));

  if (saleCount > 0) {
    return NextResponse.json(
      {
        error:
          "Cannot permanently delete a pharmacy with recorded sales. Set its status to Cancelled instead to preserve financial audit records.",
      },
      { status: 409 }
    );
  }

  const deleted = await db
    .delete(pharmacies)
    .where(eq(pharmacies.id, id))
    .returning({ id: pharmacies.id });

  if (deleted.length === 0) {
    return NextResponse.json({ error: "Pharmacy not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
