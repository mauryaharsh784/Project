import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const sha256 = (value: string, pepper = "") =>
  createHash("sha256").update(pepper).update(value).digest("hex");

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("hex");

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Human-friendly unique number, e.g. CYN-20261129-7F3A9C */
export function humanId(prefix: string): string {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `${prefix}-${d}-${randomBytes(3).toString("hex").toUpperCase()}`;
}
