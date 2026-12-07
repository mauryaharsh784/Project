import type { Request } from "express";
import { AuditLog } from "../models/index.js";
import { logger } from "../utils/logger.js";

export async function audit(req: Request, action: string, entityType: string, entityId: string, before?: unknown, after?: unknown) {
  try {
    await AuditLog.create({ actor: req.user!.id, actorEmail: req.user!.email, action, entityType, entityId, before, after, ip: req.ip, userAgent: req.get("user-agent")?.slice(0, 300) });
  } catch (e) { logger.error("audit write failed", { action, error: String(e) }); }
}
