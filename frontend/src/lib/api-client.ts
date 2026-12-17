"use client";

import { authClient } from "./auth/client";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export async function apiClient<T = Record<string, unknown>>(
  path: string,
  init?: Omit<RequestInit, "body"> & { body?: unknown }
): Promise<{ ok: boolean; status: number; data: T }> {
  const tokenRes = await (authClient as unknown as {
    token: () => Promise<{ data?: { token?: string } | null }>;
  }).token();
  const token = tokenRes?.data?.token;

  const headers = new Headers(init?.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (init?.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}
