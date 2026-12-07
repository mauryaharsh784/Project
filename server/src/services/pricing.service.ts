import { ApiError } from "../utils/ApiError.js";
import { durationLabel } from "../utils/dates.js";

interface PriceRow { currency: string; amount: number }
interface OptionRow { months: number; label?: string | null; enabled?: boolean | null; prices?: PriceRow[] }
export interface PricedProduct {
  prices?: PriceRow[];
  defaultCurrency?: string | null;
  licenseDurationDays?: number | null;
  durationOptions?: OptionRow[] | null;
  customDuration?: { enabled?: boolean | null; minMonths?: number | null; maxMonths?: number | null; pricePerMonth?: PriceRow[] } | null;
}

export interface Term { months: number; label: string; amount: number; currency: string; custom: boolean }

const amountIn = (rows: PriceRow[] | undefined, currency: string) => rows?.find((p) => p.currency === currency)?.amount;

/** Legacy products (no durationOptions) are offered as one term built from licenseDurationDays and the single price. */
export function legacyMonths(days: number): number {
  return days % 365 === 0 ? (days / 365) * 12 : Math.max(1, Math.round(days / 30));
}

/** Every term a customer may buy right now, priced in `currency`. Disabled options and options without a price in that currency are omitted. */
export function listTerms(product: PricedProduct, currency = product.defaultCurrency ?? "USD"): Term[] {
  const opts = product.durationOptions ?? [];
  if (opts.length === 0) {
    const amount = amountIn(product.prices, currency);
    if (amount === undefined) return [];
    const months = legacyMonths(product.licenseDurationDays ?? 365);
    return [{ months, label: durationLabel(months), amount, currency, custom: false }];
  }
  return opts
    .filter((o) => o.enabled !== false)
    .map((o) => ({ o, amount: amountIn(o.prices, currency) }))
    .filter((x): x is { o: OptionRow; amount: number } => x.amount !== undefined)
    .map(({ o, amount }) => ({ months: o.months, label: o.label || durationLabel(o.months), amount, currency, custom: false }))
    .sort((a, b) => a.months - b.months);
}

export function customRange(product: PricedProduct, currency = product.defaultCurrency ?? "USD") {
  const c = product.customDuration;
  const perMonth = amountIn(c?.pricePerMonth, currency);
  if (!c?.enabled || perMonth === undefined) return null;
  return { minMonths: c.minMonths ?? 1, maxMonths: c.maxMonths ?? 36, pricePerMonth: perMonth, currency };
}

/**
 * Authoritative price lookup used at checkout. The browser only says "6 months"; the amount always comes from here.
 * A listed term wins over the custom formula when both match.
 */
export function resolveTerm(product: PricedProduct, months: number, currency = product.defaultCurrency ?? "USD"): Term {
  if (!Number.isInteger(months) || months < 1) throw ApiError.badRequest("Choose a valid subscription duration.");
  const listed = listTerms(product, currency).find((t) => t.months === months);
  if (listed) return listed;
  const custom = customRange(product, currency);
  if (custom && months >= custom.minMonths && months <= custom.maxMonths) {
    return { months, label: durationLabel(months), amount: custom.pricePerMonth * months, currency, custom: true };
  }
  throw ApiError.badRequest("That subscription duration isn't available for this product.");
}

/** Shape sent to the public site: enabled terms only, no disabled/admin-only data. */
export function publicPricing(product: PricedProduct) {
  return { terms: listTerms(product), custom: customRange(product) };
}
