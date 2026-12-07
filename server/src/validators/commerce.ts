import { z } from "zod";

export const checkoutSchema = z.object({ product: z.string().trim().min(1).max(80), months: z.coerce.number().int().min(1).max(120) });
export const testPaySchema = z.object({ orderNumber: z.string().trim().min(5).max(60) });
export const activateSchema = z.object({
  key: z.string().trim().min(10).max(60),
  deviceId: z.string().trim().min(6).max(200),
  deviceName: z.string().trim().max(80).optional(),
  platform: z.string().trim().max(40).optional(),
});
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.string().trim().max(30).optional(),
  q: z.string().trim().max(100).optional(),
});

const money = z.object({ currency: z.string().length(3).transform((s) => s.toUpperCase()), amount: z.number().int().min(0).max(100_000_000) });
export const pricingSchema = z.object({
  durationOptions: z.array(z.object({
    months: z.number().int().min(1).max(120), label: z.string().trim().max(40).optional(), enabled: z.boolean(), prices: z.array(money).min(1),
  })).max(20),
  customDuration: z.object({ enabled: z.boolean(), minMonths: z.number().int().min(1).max(120), maxMonths: z.number().int().min(1).max(120), pricePerMonth: z.array(money) }),
});
const imageRef = z.string().trim().max(400).refine((v) => v === "" || /^https:\/\/[^\s]+$/.test(v) || /^\/[A-Za-z0-9._\/-]+$/.test(v), "Use an https:// image URL or a /path on this site.");
const OS = z.enum(["windows", "macos", "linux", "android", "ios", "web"]);
const productDetails = {
  name: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(160).optional(),
  description: z.string().trim().min(10, "Describe the product (at least 10 characters).").max(8000),
  features: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  image: imageRef.optional(),
  supportedOS: z.array(OS).max(6).default([]),
  activationLimit: z.number().int().min(1).max(100).default(1),
  deliveryType: z.enum(["saas", "download"]),
  accessUrl: z.string().trim().url().max(300).or(z.literal("")).optional(),
};
export const productPatchSchema = z.object({
  downloadEnabled: z.boolean().optional(),
  accessUrl: z.string().trim().url().max(300).or(z.literal("")).optional(),
  status: z.enum(["draft", "active", "archived"]).optional(),
  name: productDetails.name.optional(), tagline: productDetails.tagline, description: productDetails.description.optional(),
  features: z.array(z.string().trim().min(1).max(200)).max(20).optional(), image: imageRef.optional(),
  supportedOS: z.array(OS).max(6).optional(), activationLimit: z.number().int().min(1).max(100).optional(),
});
/** Creating a product: details + at least one priced duration. Slug and SKU are generated if omitted. */
export const createProductSchema = z.object({
  ...productDetails,
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lower-case letters, numbers and dashes only.").max(80).optional(),
  skuCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4}$/, "Exactly 4 letters or numbers.").optional(),
  publish: z.boolean().default(true),
  durationOptions: z.array(z.object({ months: z.number().int().min(1).max(120), amount: z.number().int().min(0).max(100_000_000) })).min(1, "Add at least one price.").max(20),
});
const version = z.string().trim().min(1).max(30).regex(/^[A-Za-z0-9][A-Za-z0-9._+-]*$/, "Use letters, numbers, dots and dashes.");
export const uploadUrlSchema = z.object({ version, fileName: z.string().trim().min(1).max(200), contentType: z.string().trim().max(120).default("application/octet-stream"), sizeBytes: z.number().int().positive() });
export const registerVersionSchema = z.object({
  version, storageKey: z.string().trim().min(1).max(500), fileName: z.string().trim().min(1).max(200),
  releaseNotes: z.string().trim().max(4000).optional(), makeCurrent: z.boolean().default(true),
});
export const versionPatchSchema = z.object({ available: z.boolean().optional(), makeCurrent: z.boolean().optional() });
export const extendSchema = z.object({ months: z.number().int().min(1).max(120).optional(), days: z.number().int().min(1).max(3650).optional() })
  .refine((v) => Boolean(v.months) !== Boolean(v.days), "Provide either months or days.");
export const revokeSchema = z.object({ reason: z.string().trim().min(3, "Give a reason.").max(500) });
