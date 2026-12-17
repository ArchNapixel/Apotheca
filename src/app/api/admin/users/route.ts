import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { requireSuperAdminApi } from "@/lib/auth/require-admin";
import { db } from "@/db";
import { pharmacies, pharmacyMembers } from "@/db/schema";
import { createAdminUserSchema } from "@/lib/validation/admin";
import { extractFieldErrors } from "@/lib/validation/auth";

export async function GET() {
  const { response } = await requireSuperAdminApi();
  if (response) return response;

  const rows = await db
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
    .orderBy(desc(pharmacyMembers.createdAt));

  return NextResponse.json({ users: rows });
}

export async function POST(request: Request) {
  const { response } = await requireSuperAdminApi();
  if (response) return response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createAdminUserSchema.safeParse(rawBody);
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

  // Verify target pharmacy exists
  const [pharmacy] = await db
    .select({ id: pharmacies.id })
    .from(pharmacies)
    .where(eq(pharmacies.id, data.pharmacyId))
    .limit(1);

  if (!pharmacy) {
    return NextResponse.json(
      {
        error: "Selected pharmacy does not exist.",
        fieldErrors: { pharmacyId: "Selected pharmacy does not exist." },
      },
      { status: 400 }
    );
  }

  // Prevent duplicate member email in pharmacyMembers
  const existingMember = await db
    .select({ id: pharmacyMembers.id })
    .from(pharmacyMembers)
    .where(eq(pharmacyMembers.email, data.email))
    .limit(1);

  if (existingMember.length > 0) {
    return NextResponse.json(
      {
        error: "A user with this email is already registered.",
        fieldErrors: { email: "This email is already assigned to a pharmacy." },
      },
      { status: 409 }
    );
  }

  // Provision real user account in Neon Auth without touching Super Admin's session
  const origin = request.headers.get("origin") || new URL(request.url).origin;
  const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!authBaseUrl) {
    return NextResponse.json(
      { error: "NEON_AUTH_BASE_URL is not configured." },
      { status: 500 }
    );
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

  const signUpJson = await signUpRes.json().catch(() => ({}));
  if (!signUpRes.ok || !signUpJson?.user?.id) {
    const msg =
      signUpJson?.message ||
      signUpJson?.error ||
      "Unable to create user in Neon Auth.";
    return NextResponse.json(
      {
        error: msg,
        fieldErrors: msg.toLowerCase().includes("exist")
          ? { email: "An account with this email already exists." }
          : undefined,
      },
      { status: signUpRes.status === 422 ? 409 : 400 }
    );
  }

  const [createdMember] = await db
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

  return NextResponse.json({ user: createdMember }, { status: 201 });
}
