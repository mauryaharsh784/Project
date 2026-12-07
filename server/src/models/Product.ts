import { Schema, model, type InferSchemaType } from "mongoose";

const priceSchema = new Schema(
  {
    currency: { type: String, required: true, uppercase: true, match: /^[A-Z]{3}$/ },
    /** Minor units (cents). 4999 = 49.99 */
    amount: { type: Number, required: true, min: 0, validate: Number.isInteger },
  },
  { _id: false },
);

const versionSchema = new Schema(
  {
    version: { type: String, required: true, trim: true },
    releaseNotes: { type: String, trim: true, maxlength: 4000 },
    releasedAt: { type: Date, default: Date.now },
    /** Private object key in the S3-compatible bucket. Never returned by public or customer endpoints. */
    storageKey: { type: String, trim: true, maxlength: 500 },
    fileName: { type: String, trim: true, maxlength: 200 },
    sizeBytes: { type: Number, min: 0 },
    contentType: { type: String, trim: true, maxlength: 120 },
    /** Admin switch: unavailable versions cannot be downloaded even if the file exists. */
    available: { type: Boolean, default: true },
  },
  { _id: false },
);

/** One purchasable term, e.g. 6 months. Prices are minor units per currency and are always re-read server-side at checkout. */
const durationOptionSchema = new Schema(
  {
    months: { type: Number, required: true, min: 1, max: 120, validate: Number.isInteger },
    label: { type: String, trim: true, maxlength: 40 },
    enabled: { type: Boolean, default: true },
    prices: { type: [priceSchema], default: [] },
  },
  { _id: false },
);

/** Optional admin-enabled custom term priced per month, within [minMonths, maxMonths]. */
const customDurationSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    minMonths: { type: Number, min: 1, max: 120, default: 1, validate: Number.isInteger },
    maxMonths: { type: Number, min: 1, max: 120, default: 36, validate: Number.isInteger },
    pricePerMonth: { type: [priceSchema], default: [] },
  },
  { _id: false },
);

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
    /** Four letters used in the key format CYAN-<SKU>-XXXX-XXXX-XXXX */
    skuCode: { type: String, required: true, unique: true, uppercase: true, match: /^[A-Z0-9]{4}$/ },
    tagline: { type: String, trim: true, maxlength: 160 },
    description: { type: String, required: true, trim: true, maxlength: 8000 },
    features: { type: [{ type: String, trim: true, maxlength: 200 }], default: [] },
    images: { type: [String], default: [] },
    version: { type: String, required: true, trim: true, default: "1.0.0" },
    versions: { type: [versionSchema], default: [] },
    supportedOS: { type: [{ type: String, enum: ["windows", "macos", "linux", "android", "ios", "web"] }], default: [] },
    demoUrl: { type: String, trim: true },
    prices: {
      type: [priceSchema],
      validate: [(v: unknown[]) => v.length > 0, "At least one price is required"],
    },
    /** Subscription terms. When empty the legacy single price + licenseDurationDays is offered as one term (see pricing.service). */
    durationOptions: { type: [durationOptionSchema], default: [] },
    customDuration: { type: customDurationSchema, default: () => ({}) },
    /** Admin kill-switch for file downloads of this product. */
    downloadEnabled: { type: Boolean, default: true },
    defaultCurrency: { type: String, default: "USD", uppercase: true, match: /^[A-Z]{3}$/ },
    licenseDurationDays: { type: Number, required: true, min: 1, max: 3650, default: 365 },
    activationLimit: { type: Number, required: true, min: 1, max: 100, default: 1 },
    /** saas: unlock hosted app after activation. download: authenticated download link. */
    deliveryType: { type: String, enum: ["saas", "download"], required: true, default: "saas" },
    accessUrl: { type: String, trim: true },
    downloadFile: { type: new Schema({ path: String, fileName: String, sizeBytes: Number }, { _id: false }) },
    status: { type: String, enum: ["draft", "active", "archived"], default: "draft", index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

productSchema.index({ status: 1, sortOrder: 1 });
productSchema.index({ name: "text", description: "text" });

productSchema.pre("validate", function () {
  if (!this.prices.some((p) => p.currency === this.defaultCurrency)) {
    this.invalidate("defaultCurrency", "defaultCurrency must have a matching entry in prices");
  }
  const seen = new Set<string>();
  for (const p of this.prices) {
    if (seen.has(p.currency)) this.invalidate("prices", `Duplicate price for ${p.currency}`);
    seen.add(p.currency);
  }
  const months = new Set<number>();
  for (const o of this.durationOptions ?? []) {
    if (months.has(o.months)) this.invalidate("durationOptions", `Duplicate duration: ${o.months} months`);
    months.add(o.months);
    const cur = new Set<string>();
    for (const pr of o.prices) {
      if (cur.has(pr.currency)) this.invalidate("durationOptions", `Duplicate ${pr.currency} price for ${o.months} months`);
      cur.add(pr.currency);
    }
    if (o.enabled && !o.prices.some((x) => x.currency === this.defaultCurrency)) {
      this.invalidate("durationOptions", `${o.months}-month option needs a ${this.defaultCurrency} price`);
    }
  }
  const c = this.customDuration;
  if (c?.enabled) {
    if (c.minMonths > c.maxMonths) this.invalidate("customDuration", "minMonths cannot exceed maxMonths");
    if (!c.pricePerMonth.some((x) => x.currency === this.defaultCurrency)) this.invalidate("customDuration", `Custom duration needs a ${this.defaultCurrency} per-month price`);
  }
  const versions = new Set<string>();
  for (const v of this.versions ?? []) {
    if (versions.has(v.version)) this.invalidate("versions", `Duplicate version ${v.version}`);
    versions.add(v.version);
  }
});

export type ProductDoc = InferSchemaType<typeof productSchema>;
export const Product = model("Product", productSchema);
