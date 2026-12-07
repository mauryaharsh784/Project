import type { NextFunction, Request, Response } from "express";

/** Strip MongoDB operator injection: any key starting with "$" or containing "." is removed, recursively. */
export function stripOperators<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripOperators) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith("$") || k.includes(".")) continue;
      out[k] = stripOperators(v);
    }
    return out as T;
  }
  return value;
}

export function sanitize(req: Request, _res: Response, next: NextFunction) {
  if (req.body) req.body = stripOperators(req.body);
  if (req.query) {
    const clean = stripOperators(req.query);
    for (const k of Object.keys(req.query)) delete (req.query as Record<string, unknown>)[k];
    Object.assign(req.query, clean);
  }
  if (req.params) req.params = stripOperators(req.params);
  next();
}
