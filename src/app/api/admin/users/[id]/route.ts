import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireSuperAdminApi } from "@/lib/auth/require-admin";
import { db } from "@/db";
import { pharmacies, pharmacyMembers } from "@/db/schema";
import { updateAdminUserSchema } from "@/lib/validation/admin";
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
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateAdminUserSchema.safeParse(rawBody);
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
  if (data.pharmacyId) {
    const [pharmacy] = await db
      .select({ id: pharmacies.id })
      .from(pharmacies)
      .where(eq(pharmacies.id, data.pharmacyId))
      .limit(1);
    if (!pharmacy) {
      return NextResponse.json(
        { error: "Selected pharmacy not found." },
        { status: 400 }
      );
    }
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
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  return NextResponse.json({ user: updated[0] });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: adminUser, response } = await requireSuperAdminApi();
  if (response) return response;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  const [target] = await db
    .select()
    .from(pharmacyMembers)
    .where(eq(pharmacyMembers.id, id))
    .limit(1);

  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  if (target.email.toLowerCase() === adminUser.email.toLowerCase()) {
    return NextResponse.json(
      { error: "You cannot delete your own Super Admin account." },
      { status: 400 }
    );
  }

  await db.delete(pharmacyMembers).where(eq(pharmacyMembers.id, id));
  return NextResponse.json({ ok: true });
}
