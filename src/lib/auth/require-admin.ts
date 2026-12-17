import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { auth, isSuperAdminEmail } from "./server";

export async function requireSuperAdminPage() {
  const { data: session } = await auth.getSession();
  const user = session?.user;

  if (!user) {
    redirect("/");
  }
  if (!isSuperAdminEmail(user.email)) {
    redirect("/app");
  }
  return user;
}

export async function requireSuperAdminApi() {
  const { data: session } = await auth.getSession();
  const user = session?.user;

  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!isSuperAdminEmail(user.email)) {
    return {
      user: null,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return { user, response: null };
}
