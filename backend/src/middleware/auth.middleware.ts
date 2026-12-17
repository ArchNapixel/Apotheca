import type { Request, Response, NextFunction } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  isSuperAdmin: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  if (!jwks) {
    const url = process.env.NEON_AUTH_JWKS_URL;
    if (!url) {
      throw new Error("NEON_AUTH_JWKS_URL is not configured.");
    }
    jwks = createRemoteJWKSet(new URL(url));
  }
  return jwks;
}

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const allowlist = (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowlist.includes(email.trim().toLowerCase());
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or invalid Authorization header." });
    return;
  }

  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Empty bearer token." });
    return;
  }

  try {
    const { payload } = await jwtVerify(token, getJwks());
    const id = typeof payload.sub === "string" ? payload.sub : "";
    const email = typeof payload.email === "string" ? payload.email : "";
    const name = typeof payload.name === "string" ? payload.name : "";

    if (!id || !email) {
      res.status(401).json({ error: "Invalid token claims." });
      return;
    }

    req.user = {
      id,
      email: email.toLowerCase(),
      name,
      isSuperAdmin: isSuperAdminEmail(email),
    };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token." });
  }
}

export function requireSuperAdmin(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  if (!req.user.isSuperAdmin) {
    res.status(403).json({ error: "Forbidden: Super Admin access required." });
    return;
  }
  next();
}
