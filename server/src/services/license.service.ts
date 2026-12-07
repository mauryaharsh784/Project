export type LicenseState = "active" | "expired" | "revoked";

interface StateInput { status: string; expiresAt: Date | string; startsAt?: Date | string | null }

/**
 * The single rule for "can this licence be used right now". The stored `status` is only a cache refreshed by the
 * hourly job; access decisions always use the dates, so a licence stops working the instant it expires.
 */
export function licenseState(l: StateInput, now = new Date()): LicenseState {
  if (l.status === "revoked") return "revoked";
  if (l.status === "expired" || new Date(l.expiresAt).getTime() <= now.getTime()) return "expired";
  return "active";
}
export const isUsable = (l: StateInput, now = new Date()) => licenseState(l, now) === "active";
