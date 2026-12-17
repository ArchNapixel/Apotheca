import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { requireSuperAdminApi } from "@/lib/auth/require-admin";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { planSchema } from "@/lib/validation/admin";
import { extractFieldErrors } from "@/lib/validation/auth";

export async function GET() {
  const { response } = await requireSuperAdminApi();
  if (response) return response;

  const rows = await db.select().from(plans).orderBy(asc(plans.monthlyPrice));
  return NextResponse.json({ plans: rows });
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

  const parsed = planSchema.safeParse(rawBody);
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

  return NextResponse.json({ plan: created }, { status: 201 });
}
