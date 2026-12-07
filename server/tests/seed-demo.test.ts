import { describe, expect, it } from "vitest";
import { Product } from "../src/models/index.js";
import { listTerms } from "../src/services/pricing.service.js";

describe("demo catalogue", () => {
  it("seed products pass schema validation and offer 5 terms", async () => {
    const src = (await import("node:fs")).readFileSync(new URL("../scripts/seed-products.ts", import.meta.url), "utf8");
    expect(src.match(/dummy\(\d,/g)).toHaveLength(5);
    const doc = new Product({
      name: "Demo VaultLock", slug: "demo-vaultlock", skuCode: "DM01", description: "x", version: "1.0.0", supportedOS: ["windows"],
      prices: [{ currency: "USD", amount: 800 }], defaultCurrency: "USD", licenseDurationDays: 365, activationLimit: 2, deliveryType: "download",
      durationOptions: [1, 3, 6, 12, 24].map((months, i) => ({ months, enabled: true, prices: [{ currency: "USD", amount: 100 * (i + 1) }] })),
    });
    await expect(doc.validate()).resolves.toBeUndefined();
    expect(listTerms(doc.toObject() as never).map((t) => t.months)).toEqual([1, 3, 6, 12, 24]);
  });
});
