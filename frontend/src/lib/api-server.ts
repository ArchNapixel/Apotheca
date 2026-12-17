import { auth } from "./auth/server";

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:4000";

export async function apiServer<T>(
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T }> {
  const tokenRes = await (auth as unknown as {
    token: () => Promise<{ data?: { token?: string } | null }>;
  }).token();
  const token = tokenRes?.data?.token;

  const headers = new Headers(init?.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${BACKEND_URL}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}
