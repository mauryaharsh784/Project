import { describe, expect, it } from "vitest";
import { addMonths } from "../src/utils/dates.js";
import { legacyMonths, listTerms, resolveTerm, publicPricing } from "../src/services/pricing.service.js";

const d = (s: string) => new Date(s);
const opt = (months: number, amount: number, enabled = true) => ({ months, enabled, prices: [{ currency: "USD", amount }] });
const product = () => ({
  defaultCurrency: "USD", prices: [{ currency: "USD", amount: 7900 }], licenseDurationDays: 365,
  durationOptions: [opt(1, 1000), opt(3, 2500), opt(6, 4500), opt(12, 8000), opt(24, 15000), opt(2, 1700, false)],
  customDuration: { enabled: true, minMonths: 2, maxMonths: 36, pricePerMonth: [{ currency: "USD", amount: 900 }] },
});

describe("addMonths (backend-authoritative expiry)", () => {
  it("1, 6, 12 and 24 month terms land on the same calendar day", () => {
    const start = d("2026-11-29T10:30:00Z");
    expect(addMonths(start, 1).toISOString()).toBe("2026-12-29T10:30:00.000Z");
    expect(addMonths(start, 6).toISOString()).toBe("2027-05-29T10:30:00.000Z");
    expect(addMonths(start, 12).toISOString()).toBe("2027-11-29T10:30:00.000Z");
    expect(addMonths(start, 24).toISOString()).toBe("2028-11-29T10:30:00.000Z");
  });
  it("clamps to the last day of shorter months instead of overflowing", () => {
    expect(addMonths(d("2027-01-31T00:00:00Z"), 1).toISOString()).toBe("2027-02-28T00:00:00.000Z");
    expect(addMonths(d("2028-01-31T00:00:00Z"), 1).toISOString()).toBe("2028-02-29T00:00:00.000Z");
    expect(addMonths(d("2028-02-29T00:00:00Z"), 12).toISOString()).toBe("2029-02-28T00:00:00.000Z");
  });
  it("crosses year boundaries and rejects invalid input", () => {
    expect(addMonths(d("2026-11-15T00:00:00Z"), 3).toISOString()).toBe("2027-02-15T00:00:00.000Z");
    expect(() => addMonths(new Date(), 0)).toThrow();
    expect(() => addMonths(new Date(), 1.5)).toThrow();
  });
});

describe("pricing terms", () => {
  it("lists only enabled options, sorted, with admin-configured prices", () => {
    expect(listTerms(product()).map((t) => [t.months, t.amount])).toEqual([[1, 1000], [3, 2500], [6, 4500], [12, 8000], [24, 15000]]);
  });
  it("resolves the price on the server from months alone", () => {
    expect(resolveTerm(product(), 6).amount).toBe(4500);
    expect(resolveTerm(product(), 12)).toMatchObject({ amount: 8000, currency: "USD", custom: false });
  });
  it("rejects a disabled or unknown duration", () => {
    // A disabled listed option is ignored: 2 months falls through to the custom per-month formula (2 x 900), not the disabled 1700.
    expect(resolveTerm(product(), 2)).toMatchObject({ amount: 1800, custom: true });
    const noCustom = { ...product(), customDuration: { enabled: false } };
    expect(() => resolveTerm(noCustom, 2)).toThrow(/isn't available/);
    expect(() => resolveTerm(noCustom, 5)).toThrow(/isn't available/);
    expect(() => resolveTerm(product(), 0)).toThrow(/valid/);
    expect(() => resolveTerm(product(), 1.5)).toThrow(/valid/);
  });
  it("prices custom durations per month inside the configured bounds only", () => {
    expect(resolveTerm(product(), 9)).toMatchObject({ months: 9, amount: 8100, custom: true });
    expect(() => resolveTerm(product(), 37)).toThrow();
  });
  it("a listed option beats the custom formula", () => {
    expect(resolveTerm(product(), 12).custom).toBe(false);
  });
  it("legacy products without options are offered as a single term", () => {
    const legacy = { defaultCurrency: "USD", prices: [{ currency: "USD", amount: 4900 }], licenseDurationDays: 365 };
    expect(listTerms(legacy)).toEqual([{ months: 12, label: "12 months (1 year)", amount: 4900, currency: "USD", custom: false }]);
    expect(legacyMonths(730)).toBe(24);
    expect(legacyMonths(90)).toBe(3);
  });
  it("public pricing never includes disabled options", () => {
    const pub = publicPricing(product());
    expect(pub.terms.some((t) => t.months === 2)).toBe(false);
    expect(pub.custom).toMatchObject({ minMonths: 2, maxMonths: 36, pricePerMonth: 900 });
  });
});
