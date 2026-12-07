import type { Price, Product, OS, Term } from "./types";

export function formatMoney(amountMinor: number, currency = "USD", locale = "en-US") {
  return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: amountMinor % 100 === 0 ? 0 : 2 }).format(amountMinor / 100);
}

export function priceOf(p: Pick<Product, "prices" | "defaultCurrency">): Price {
  return p.prices.find((x) => x.currency === p.defaultCurrency) ?? p.prices[0];
}

export const OS_LABEL: Record<OS, string> = { windows: "Windows", macos: "macOS", linux: "Linux", android: "Android", ios: "iOS", web: "Web" };

export function durationLabel(days: number) {
  if (days % 365 === 0) { const y = days / 365; return `${y} year${y > 1 ? "s" : ""}`; }
  if (days % 30 === 0) { const m = days / 30; return `${m} month${m > 1 ? "s" : ""}`; }
  return `${days} days`;
}

export function monthsLabel(months: number) {
  if (months % 12 === 0) { const y = months / 12; return y === 1 ? "12 months (1 year)" : `${months} months (${y} years)`; }
  return months === 1 ? "1 month" : `${months} months`;
}

/** Terms to offer. Falls back to a single term built from the legacy price when the API returned none. */
export function termsOf(p: Product): Term[] {
  if (p.terms?.length) return p.terms;
  const pr = priceOf(p);
  const months = p.licenseDurationDays % 365 === 0 ? (p.licenseDurationDays / 365) * 12 : Math.max(1, Math.round(p.licenseDurationDays / 30));
  return [{ months, label: monthsLabel(months), amount: pr.amount, currency: pr.currency, custom: false }];
}

/** The price shown on cards: the 12-month term when offered, otherwise the first one. */
export function displayTerm(p: Product): Term {
  const t = termsOf(p);
  return t.find((x) => x.months === 12) ?? t[0];
}

/** Display-only estimate. The server computes the authoritative expiry from the verified payment time. */
export function addMonthsUTC(from: Date, months: number): Date {
  const d = new Date(from.getTime()); const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d;
}

export const formatDate = (d: string | Date | undefined) => d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—";
export const formatDateTime = (d: string | Date | undefined) => d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", timeZoneName: "short" }) : "—";
