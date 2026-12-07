import type { Request, RequestHandler } from "express";
import { User } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { ACCESS_COOKIE, verifyAccess } from "../services/auth.service.js";

export interface AuthUser { id: string; email: string; name: string; role: "customer" | "admin"; emailVerified: boolean }
declare module "express-serve-static-core" { interface Request { user?: AuthUser } }

/** Authenticates from the HTTP-only access cookie and re-checks the account in the database so suspensions take effect immediately. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = req.cookies?.[ACCESS_COOKIE];
    const claims = typeof token === "string" ? verifyAccess(token) : null;
    if (!claims) throw ApiError.unauthorized();
    const u = await User.findById(claims.sub).select("name email role status emailVerified");
    if (!u || u.status !== "active") throw ApiError.unauthorized();
    req.user = { id: String(u._id), email: u.email, name: u.name, role: u.role, emailVerified: u.emailVerified };
    next();
  } catch (e) { next(e); }
};

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (req.user.role !== "admin") return next(ApiError.forbidden("Administrator access required."));
  next();
};

export const noStore: RequestHandler = (_req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); };
export const actorOf = (req: Request) => req.user!;
