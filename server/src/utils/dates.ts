/**
 * Calendar-month arithmetic in UTC. Jan 31 + 1 month = Feb 28/29 (clamped), never Mar 2/3.
 * The backend is the only authority on expiry: the browser shows an estimate, the server computes the real date.
 */
export function addMonths(from: Date, months: number): Date {
  if (!Number.isInteger(months) || months < 1) throw new RangeError("months must be a positive integer");
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

export const addDays = (from: Date, days: number) => new Date(from.getTime() + days * 86_400_000);
export const daysBetween = (a: Date, b: Date) => Math.max(1, Math.round((b.getTime() - a.getTime()) / 86_400_000));

export function durationLabel(months: number): string {
  if (months % 12 === 0) { const y = months / 12; return y === 1 ? "12 months (1 year)" : `${months} months (${y} years)`; }
  return months === 1 ? "1 month" : `${months} months`;
}
