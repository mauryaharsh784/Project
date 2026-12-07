import type { Request, Response } from "express";
import { Activation, AuditLog, Download, License, Order, Product, User } from "../models/index.js";
import { randomInt } from "node:crypto";
import { storageConfigured } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { addDays, addMonths } from "../utils/dates.js";
import { decryptKey, maskKey } from "../utils/licenseKey.js";
import { audit } from "../services/audit.service.js";
import { licenseState } from "../services/license.service.js";
import { sendReceiptOnce } from "../services/fulfillment.service.js";
import { buildKey, deleteObject, hasAllowedExtension, headObject, isLocalStorage, maxUploadBytes, presignUpload, safeFileName, saveLocalUpload, verifyLocalUpload } from "../services/storage.service.js";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const page = (req: Request) => { const q = req.query as unknown as { page: number; limit: number }; return { page: q.page, limit: q.limit, skip: (q.page - 1) * q.limit }; };

export async function stats(_req: Request, res: Response) {
  const now = new Date(); const d30 = addDays(now, -30);
  const [paid, revenue, active, expiring, downloads, emailFailed, pending] = await Promise.all([
    Order.countDocuments({ status: "paid" }),
    Order.aggregate([{ $match: { status: "paid" } }, { $group: { _id: "$currency", total: { $sum: "$total" } } }]),
    License.countDocuments({ status: "active", expiresAt: { $gt: now } }),
    License.countDocuments({ status: "active", expiresAt: { $gt: now, $lte: addDays(now, 30) } }),
    Download.countDocuments({ outcome: "completed", createdAt: { $gte: d30 } }),
    Order.countDocuments({ status: "paid", "receiptEmail.status": "failed" }),
    Order.countDocuments({ status: "pending", createdAt: { $gte: d30 } }),
  ]);
  res.json({ paidOrders: paid, revenue: revenue.map((r) => ({ currency: r._id, total: r.total })), activeLicenses: active, expiringIn30Days: expiring, downloads30d: downloads, receiptEmailFailures: emailFailed, pendingCheckouts30d: pending });
}

/* ------------------------------- Orders ------------------------------- */
export async function listOrders(req: Request, res: Response) {
  const { page: pg, limit, skip } = page(req);
  const { status, q } = req.query as { status?: string; q?: string };
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(esc(q), "i");
    const users = await User.find({ $or: [{ email: rx }, { name: rx }] }).select("_id").limit(200).lean();
    filter.$or = [{ orderNumber: rx }, { user: { $in: users.map((u) => u._id) } }];
  }
  const [rows, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("user", "name email").populate("payment", "providerTransactionId status invoiceNumber paidAt").lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ page: pg, limit, total, orders: rows.map((o: any) => ({
    id: String(o._id), orderNumber: o.orderNumber, status: o.status, total: o.total, currency: o.currency, createdAt: o.createdAt, paidAt: o.paidAt,
    customer: o.user && { id: String(o.user._id), name: o.user.name, email: o.user.email },
    product: o.items[0]?.productName, duration: o.items[0]?.durationLabel, durationMonths: o.items[0]?.durationMonths,
    transactionId: o.payment?.providerTransactionId, paymentStatus: o.payment?.status ?? (o.status === "pending" ? "awaiting payment" : o.status), failureReason: o.failureReason,
    receiptEmail: o.receiptEmail?.status, receiptAttempts: o.receiptEmail?.attempts, receiptError: o.receiptEmail?.lastError,
  })) });
}

export async function resendReceipt(req: Request, res: Response) {
  const order = await Order.findById(req.params.id).select("status orderNumber");
  if (!order) throw ApiError.notFound("Order not found");
  if (order.status !== "paid") throw ApiError.badRequest("Only paid orders have a receipt.");
  const result = await sendReceiptOnce(String(order._id), { force: true });
  await audit(req, "order.resend_receipt", "Order", String(order._id), undefined, { result });
  if (result === "failed") throw new ApiError(502, "The email provider rejected the message. See the order's email error for details.");
  res.json({ result });
}

/* ------------------------------ Licences ------------------------------ */
const licenseFilter = (status?: string) => {
  const now = new Date();
  if (status === "active") return { status: { $in: ["active", "inactive"] }, expiresAt: { $gt: now } };
  if (status === "expired") return { status: { $ne: "revoked" }, $or: [{ status: "expired" }, { expiresAt: { $lte: now } }] };
  if (status === "revoked") return { status: "revoked" };
  return {};
};

export async function listLicenses(req: Request, res: Response) {
  const { page: pg, limit, skip } = page(req);
  const { status, q } = req.query as { status?: string; q?: string };
  const filter: Record<string, unknown> = licenseFilter(status);
  if (q) {
    const rx = new RegExp(esc(q), "i");
    const users = await User.find({ $or: [{ email: rx }, { name: rx }] }).select("_id").limit(200).lean();
    const and = [filter, { $or: [{ user: { $in: users.map((u) => u._id) } }, { keyLast4: q.toUpperCase().slice(-4) }, { paymentTransactionId: rx }] }];
    Object.keys(filter).forEach((k) => delete filter[k]); filter.$and = and;
  }
  const [rows, total] = await Promise.all([
    License.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("user", "name email").populate("product", "name skuCode").populate("order", "orderNumber currency total").lean(),
    License.countDocuments(filter),
  ]);
  res.json({ page: pg, limit, total, licenses: rows.map((l: any) => ({
    id: String(l._id), maskedKey: maskKey(l.keyLast4, l.product?.skuCode ?? "XXXX"), state: licenseState(l), storedStatus: l.status,
    customer: l.user && { id: String(l.user._id), name: l.user.name, email: l.user.email }, product: l.product?.name, order: l.order?.orderNumber,
    durationMonths: l.durationMonths, startsAt: l.startsAt, expiresAt: l.expiresAt, transactionId: l.paymentTransactionId,
    activationCount: l.activationCount, activationLimit: l.activationLimit, renewalCount: l.renewalCount, revokedReason: l.revokedReason,
  })) });
}

export async function getLicense(req: Request, res: Response) {
  const l: any = await License.findById(req.params.id).select("+keyEnc").populate("user", "name email").populate("product", "name skuCode").populate("order", "orderNumber currency total").lean();
  if (!l) throw ApiError.notFound("Licence not found");
  const [activations, downloads] = await Promise.all([
    Activation.find({ license: l._id }).sort({ createdAt: -1 }).select("deviceName platform status activatedAt ip").lean(),
    Download.find({ license: l._id, outcome: { $ne: "issued" } }).sort({ createdAt: -1 }).limit(100).select("version fileName outcome downloadedAt ip createdAt").lean(),
  ]);
  await audit(req, "license.view_key", "License", String(l._id));
  const { keyEnc, ...rest } = l;
  res.json({ license: { ...rest, state: licenseState(l), key: keyEnc ? decryptKey(keyEnc) : null }, activations, downloads });
}

export async function extendLicense(req: Request, res: Response) {
  const l = await License.findById(req.params.id);
  if (!l) throw ApiError.notFound("Licence not found");
  if (l.status === "revoked") throw ApiError.conflict("Reinstate the licence before extending it.");
  const before = { expiresAt: l.expiresAt, status: l.status };
  const base = l.expiresAt.getTime() > Date.now() ? l.expiresAt : new Date(); // extending a lapsed licence restarts from today
  l.expiresAt = req.body.months ? addMonths(base, req.body.months) : addDays(base, req.body.days);
  l.status = "active"; l.renewalCount += 1;
  l.reminderSentAt = undefined; l.expiredNoticeSentAt = undefined;
  await l.save();
  await audit(req, "license.extend", "License", String(l._id), before, { expiresAt: l.expiresAt, ...req.body });
  res.json({ expiresAt: l.expiresAt, state: licenseState(l) });
}

export async function revokeLicense(req: Request, res: Response) {
  const l = await License.findById(req.params.id);
  if (!l) throw ApiError.notFound("Licence not found");
  const before = { status: l.status };
  l.status = "revoked"; l.revokedAt = new Date(); l.revokedReason = req.body.reason;
  await l.save();
  await audit(req, "license.revoke", "License", String(l._id), before, { status: "revoked", reason: req.body.reason });
  res.json({ state: "revoked" });
}

export async function reinstateLicense(req: Request, res: Response) {
  const l = await License.findById(req.params.id);
  if (!l || l.status !== "revoked") throw ApiError.badRequest("Only revoked licences can be reinstated.");
  l.status = l.expiresAt.getTime() > Date.now() ? "active" : "expired"; l.revokedAt = undefined; l.revokedReason = undefined;
  await l.save();
  await audit(req, "license.reinstate", "License", String(l._id), { status: "revoked" }, { status: l.status });
  res.json({ state: licenseState(l) });
}

export async function listDownloads(req: Request, res: Response) {
  const { page: pg, limit, skip } = page(req);
  const filter: Record<string, unknown> = { outcome: { $ne: "issued" } };
  const [rows, total] = await Promise.all([
    Download.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("user", "name email").populate("product", "name").select("version fileName outcome ip createdAt downloadedAt user product license").lean(),
    Download.countDocuments(filter),
  ]);
  res.json({ page: pg, limit, total, downloads: rows });
}

/* ------------------------------ Products ------------------------------ */
const adminProduct = (p: any) => ({
  id: String(p._id), name: p.name, slug: p.slug, tagline: p.tagline, description: p.description, features: p.features, image: p.images?.[0] ?? "", supportedOS: p.supportedOS, activationLimit: p.activationLimit, skuCode: p.skuCode, status: p.status, deliveryType: p.deliveryType, defaultCurrency: p.defaultCurrency,
  version: p.version, accessUrl: p.accessUrl, downloadEnabled: p.downloadEnabled, prices: p.prices, durationOptions: p.durationOptions, customDuration: p.customDuration,
  versions: (p.versions ?? []).map((v: any) => ({ version: v.version, fileName: v.fileName, sizeBytes: v.sizeBytes, available: v.available, hasFile: Boolean(v.storageKey), releasedAt: v.releasedAt, releaseNotes: v.releaseNotes })),
});

export async function listProducts(_req: Request, res: Response) {
  res.json({ products: (await Product.find().sort({ sortOrder: 1 }).lean()).map(adminProduct) });
}

async function loadProduct(id: unknown) {
  const p = await Product.findById(id);
  if (!p) throw ApiError.notFound("Product not found");
  return p;
}

export async function updatePricing(req: Request, res: Response) {
  const p = await loadProduct(req.params.id);
  const before = { durationOptions: p.durationOptions, customDuration: p.customDuration };
  p.set("durationOptions", req.body.durationOptions);
  p.set("customDuration", req.body.customDuration);
  await p.save(); // schema hooks reject duplicate months, missing default-currency prices, min > max ...
  await audit(req, "product.pricing", "Product", String(p._id), before, req.body);
  res.json({ product: adminProduct(p) });
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60) || "product";
const SKU_CHARS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

/** Admin adds a product. It is live on the public Products page as soon as it is saved with publish = true. */
export async function createProduct(req: Request, res: Response) {
  const b = req.body;
  const slug = b.slug ?? slugify(b.name);
  if (await Product.exists({ slug })) throw ApiError.conflict(`A product with the address "${slug}" already exists. Choose another name or address.`);
  let skuCode = b.skuCode as string | undefined;
  if (skuCode) { if (await Product.exists({ skuCode })) throw ApiError.conflict(`SKU code ${skuCode} is already used.`); }
  else {
    for (let i = 0; i < 20 && !skuCode; i++) {
      const c = Array.from({ length: 4 }, () => SKU_CHARS[randomInt(SKU_CHARS.length)]).join("");
      if (!(await Product.exists({ skuCode: c }))) skuCode = c;
    }
    if (!skuCode) throw new ApiError(500, "Could not generate a unique SKU code.");
  }
  const options = [...b.durationOptions].sort((x: any, y: any) => x.months - y.months);
  const yearly = options.find((o: any) => o.months === 12) ?? options[options.length - 1];
  const last = await Product.findOne().sort({ sortOrder: -1 }).select("sortOrder").lean();
  const product = await Product.create({
    name: b.name, slug, skuCode, tagline: b.tagline || undefined, description: b.description, features: b.features,
    images: b.image ? [b.image] : [], supportedOS: b.supportedOS, activationLimit: b.activationLimit, deliveryType: b.deliveryType,
    accessUrl: b.deliveryType === "saas" && b.accessUrl ? b.accessUrl : undefined,
    defaultCurrency: "USD", prices: [{ currency: "USD", amount: yearly.amount }], licenseDurationDays: Math.min(3650, yearly.months * 30),
    durationOptions: options.map((o: any) => ({ months: o.months, enabled: true, prices: [{ currency: "USD", amount: o.amount }] })),
    version: "1.0.0", versions: [{ version: "1.0.0", releaseNotes: "Initial release." }],
    status: b.publish ? "active" : "draft", sortOrder: (last?.sortOrder ?? 0) + 1,
  });
  await audit(req, "product.create", "Product", String(product._id), undefined, { name: product.name, slug, status: product.status });
  res.status(201).json({ product: adminProduct(product) });
}

/**
 * Admin removes a product. If it has never been sold it is deleted for good (and its files are removed from storage).
 * If customers have ordered it, deleting would orphan their orders and licences, so it is archived instead:
 * hidden from the site and from new purchases, while existing customers keep their licences and downloads' history.
 */
export async function deleteProduct(req: Request, res: Response) {
  const p = await loadProduct(req.params.id);
  const [orders, licenses] = await Promise.all([Order.countDocuments({ "items.product": p._id }), License.countDocuments({ product: p._id })]);
  if (orders > 0 || licenses > 0) {
    p.status = "archived"; await p.save();
    await audit(req, "product.archive", "Product", String(p._id), undefined, { orders, licenses });
    return void res.json({ removed: false, archived: true, message: "This product has customer orders, so it was archived instead of deleted. It no longer appears on the website." });
  }
  if (storageConfigured()) for (const v of p.versions) if (v.storageKey) await deleteObject(v.storageKey).catch(() => {});
  await p.deleteOne();
  await audit(req, "product.delete", "Product", String(p._id), { name: p.name, slug: p.slug });
  res.json({ removed: true, archived: false, message: "Product deleted." });
}

export async function patchProduct(req: Request, res: Response) {
  const p = await loadProduct(req.params.id);
  const before = { downloadEnabled: p.downloadEnabled, accessUrl: p.accessUrl, status: p.status, name: p.name };
  if (req.body.downloadEnabled !== undefined) p.downloadEnabled = req.body.downloadEnabled;
  if (req.body.accessUrl !== undefined) p.accessUrl = req.body.accessUrl || undefined;
  if (req.body.status) p.status = req.body.status;
  for (const k of ["name", "description", "features", "supportedOS", "activationLimit"] as const) if (req.body[k] !== undefined) p.set(k, req.body[k]);
  if (req.body.tagline !== undefined) p.tagline = req.body.tagline || undefined;
  if (req.body.image !== undefined) p.images = req.body.image ? [req.body.image] : [];
  await p.save();
  await audit(req, "product.update", "Product", String(p._id), before, req.body);
  res.json({ product: adminProduct(p) });
}

export async function uploadUrl(req: Request, res: Response) {
  const p = await loadProduct(req.params.id);
  const { version, fileName, contentType, sizeBytes } = req.body;
  if (!hasAllowedExtension(fileName)) throw ApiError.badRequest("That file type isn't allowed. Use .zip, .exe, .msi, .dmg, .pkg, .deb, .rpm, .apk, .AppImage, .tar.gz or .7z.");
  if (sizeBytes > maxUploadBytes()) throw ApiError.badRequest(`File is larger than the ${Math.round(maxUploadBytes() / 1048576)} MB limit.`);
  const key = buildKey(p.slug, version, fileName);
  res.json({ uploadUrl: await presignUpload(key, contentType), storageKey: key, method: "PUT", headers: { "Content-Type": contentType }, expiresInSeconds: 900 });
}

/** Local-storage replacement for the S3 presigned PUT: a signed, expiring URL that streams the request body to disk. */
export async function localUpload(req: Request, res: Response) {
  if (!isLocalStorage()) throw ApiError.notFound("Not found");
  const key = String(req.query.key ?? ""), exp = Number(req.query.exp), sig = String(req.query.sig ?? "");
  if (!verifyLocalUpload(key, exp, sig) || !key.startsWith("products/") || key.includes("..")) throw ApiError.forbidden("This upload link is invalid or has expired.");
  const size = await saveLocalUpload(key, req, maxUploadBytes());
  res.status(200).json({ ok: true, size });
}

export async function registerVersion(req: Request, res: Response) {
  const p = await loadProduct(req.params.id);
  const { version, storageKey, fileName, releaseNotes, makeCurrent } = req.body;
  if (!storageKey.startsWith(`products/${p.slug}/`) || storageKey.includes("..")) throw ApiError.badRequest("Invalid storage key for this product.");
  const head = await headObject(storageKey);
  if (!head) throw ApiError.badRequest("The file hasn't finished uploading. Upload it, then register the version.");
  if (head.size > maxUploadBytes()) { await deleteObject(storageKey).catch(() => {}); throw ApiError.badRequest("Uploaded file exceeds the size limit and was removed."); }
  const entry = { version, storageKey, fileName: safeFileName(fileName), sizeBytes: head.size, contentType: head.contentType, releaseNotes, releasedAt: new Date(), available: true };
  const idx = p.versions.findIndex((v) => v.version === version);
  const old = idx >= 0 ? p.versions[idx].storageKey : undefined;
  if (idx >= 0) Object.assign(p.versions[idx], entry); else p.versions.push(entry);
  if (makeCurrent) p.version = version;
  await p.save();
  if (old && old !== storageKey) await deleteObject(old).catch(() => {}); // replaced file: don't leave orphans in the bucket
  await audit(req, "product.version", "Product", String(p._id), undefined, { version, fileName: entry.fileName, sizeBytes: head.size, makeCurrent });
  res.status(201).json({ product: adminProduct(p) });
}

export async function patchVersion(req: Request, res: Response) {
  const p = await loadProduct(req.params.id);
  const v = p.versions.find((x) => x.version === req.params.version);
  if (!v) throw ApiError.notFound("Version not found");
  if (req.body.available !== undefined) v.available = req.body.available;
  if (req.body.makeCurrent) { if (!v.storageKey) throw ApiError.badRequest("That version has no file."); p.version = v.version; }
  await p.save();
  await audit(req, "product.version_update", "Product", String(p._id), undefined, { version: v.version, ...req.body });
  res.json({ product: adminProduct(p) });
}

export async function auditLog(_req: Request, res: Response) {
  res.json({ entries: await AuditLog.find().sort({ createdAt: -1 }).limit(100).select("actorEmail action entityType entityId createdAt").lean() });
}
