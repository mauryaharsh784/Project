import { Product } from "../models/index.js";
import { publicPricing, type PricedProduct } from "./pricing.service.js";

/** Fields safe to show publicly. Excludes downloadFile.path and accessUrl (revealed only after activation). */
const PUBLIC_FIELDS = "name slug skuCode tagline description features images version supportedOS demoUrl prices defaultCurrency licenseDurationDays activationLimit deliveryType sortOrder durationOptions customDuration";

/** Replaces raw admin pricing structures with the customer-facing term list; never leaks disabled options. */
function toPublic<T extends PricedProduct>(p: T) {
  const { durationOptions: _o, customDuration: _c, ...rest } = p as T & { durationOptions?: unknown; customDuration?: unknown };
  return { ...rest, ...publicPricing(p) };
}

export async function listPublicProducts(filter: { q?: string; os?: string; delivery?: string }) {
  const query: Record<string, unknown> = { status: "active" };
  if (filter.os) query.supportedOS = filter.os;
  if (filter.delivery) query.deliveryType = filter.delivery;
  if (filter.q) {
    const safe = filter.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [{ name: new RegExp(safe, "i") }, { tagline: new RegExp(safe, "i") }, { description: new RegExp(safe, "i") }];
  }
  const rows = await Product.find(query).select(PUBLIC_FIELDS).sort({ sortOrder: 1, createdAt: 1 }).lean();
  return rows.map((r) => toPublic(r as unknown as PricedProduct));
}

export async function getPublicProduct(slug: string) {
  const row = await Product.findOne({ slug, status: "active" }).select(PUBLIC_FIELDS).lean();
  return row ? toPublic(row as unknown as PricedProduct) : null;
}
