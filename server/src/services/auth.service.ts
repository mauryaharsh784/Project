import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { CookieOptions, Response } from "express";
import { env, isProd } from "../config/env.js";

export const ACCESS_COOKIE = "cy_at";
export const REFRESH_COOKIE = "cy_rt";
const ACCESS_TTL_S = 15 * 60;
const REFRESH_TTL_S = 30 * 24 * 3600;

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
// Compared against when the account doesn't exist so response time doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);
export async function verifyPassword(pw: string, hash?: string | null) {
  const ok = await bcrypt.compare(pw, hash ?? DUMMY_HASH);
  return Boolean(hash) && ok;
}

export interface AccessClaims { sub: string; role: "customer" | "admin" }
export interface RefreshClaims { sub: string; v: number }

export const signAccess = (c: AccessClaims) => jwt.sign(c, env.JWT_ACCESS_SECRET, { expiresIn: ACCESS_TTL_S, issuer: "cyantra", audience: "access" });
export const signRefresh = (c: RefreshClaims) => jwt.sign(c, env.JWT_REFRESH_SECRET, { expiresIn: REFRESH_TTL_S, issuer: "cyantra", audience: "refresh" });

export function verifyAccess(token: string): AccessClaims | null {
  try { return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: "cyantra", audience: "access" }) as AccessClaims; } catch { return null; }
}
export function verifyRefresh(token: string): RefreshClaims | null {
  try { return jwt.verify(token, env.JWT_REFRESH_SECRET, { issuer: "cyantra", audience: "refresh" }) as RefreshClaims; } catch { return null; }
}


const base = (): CookieOptions => ({
  httpOnly: true,
  secure: isProd,
  sameSite: isProd ? "none" : "lax",
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
});

export function setAuthCookies(res: Response, user: { id: string; role: "customer" | "admin"; tokenVersion: number }) {
  res.cookie(ACCESS_COOKIE, signAccess({ sub: user.id, role: user.role }), { ...base(), path: "/", maxAge: ACCESS_TTL_S * 1000 });
  res.cookie(REFRESH_COOKIE, signRefresh({ sub: user.id, v: user.tokenVersion }), { ...base(), path: "/api/auth", maxAge: REFRESH_TTL_S * 1000 });
}
export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...base(), path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...base(), path: "/api/auth" });
}
