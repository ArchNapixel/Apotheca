import { NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { requireSuperAdminApi } from "@/lib/auth/require-admin";
import { db } from "@/db";
import { plans, subscriptions } from "@/db/schema";
import { updatePlanSchema } from "@/lib/validation/admin";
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
    return NextResponse.json({ error: "Invalid plan ID." }, { status: 400 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updatePlanSchema.safeParse(rawBody);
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

  if (updated.length === 0) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }

  return NextResponse.json({ plan: updated[0] });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { response } = await requireSuperAdminApi();
  if (response) return response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid plan ID." }, { status: 400 });
  }

  const [{ usedCount }] = await db
    .select({ usedCount: count() })
    .from(subscriptions)
    .where(eq(subscriptions.planId, id));

  if (usedCount > 0) {
    return NextResponse.json(
      {
        error:
          "Cannot delete a plan that is currently assigned to pharmacies. Deactivate it instead.",
      },
      { status: 409 }
    );
  }

  const deleted = await db
    .delete(plans)
    .where(eq(plans.id, id))
    .returning({ id: plans.id });

  if (deleted.length === 0) {
    return NextResponse.json({ error: "Plan not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
