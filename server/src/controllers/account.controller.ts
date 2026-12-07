import type { Request, Response } from "express";
import { pipeline } from "node:stream/promises";
import { Activation, Download, License, Order, Payment } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { sha256 } from "../utils/crypto.js";
import { env } from "../config/env.js";
import { decryptKey, hashLicenseKey, maskKey } from "../utils/licenseKey.js";
import { completeTestPayment, createCheckout } from "../services/checkout.service.js";
import { licenseState, isUsable } from "../services/license.service.js";
import { issueDownloadLink, redeemDownload, unlockAccess } from "../services/download.service.js";
import { getObjectStream, isLocalStorage, presignDownload, safeFileName } from "../services/storage.service.js";

const meta = (req: Request) => ({ ip: req.ip, userAgent: req.get("user-agent") });

export async function checkout(req: Request, res: Response) {
  res.status(201).json(await createCheckout(req.user!.id, req.body));
}

export async function testPay(req: Request, res: Response) {
  res.json(await completeTestPayment(req.user!.id, String(req.body.orderNumber)));
}

const licenseView = (l: any, key?: string) => ({
  id: String(l._id), state: licenseState(l), maskedKey: maskKey(l.keyLast4, l.product?.skuCode ?? "XXXX"),
  ...(key ? { key } : {}),
  startsAt: l.startsAt, purchasedAt: l.purchasedAt, expiresAt: l.expiresAt, durationMonths: l.durationMonths,
  activationLimit: l.activationLimit, activationCount: l.activationCount, order: l.order?.orderNumber ?? undefined,
  product: l.product && { id: String(l.product._id), name: l.product.name, slug: l.product.slug, version: l.product.version, deliveryType: l.product.deliveryType, image: l.product.images?.[0] },
});

export async function listOrders(req: Request, res: Response) {
  const orders = await Order.find({ user: req.user!.id }).sort({ createdAt: -1 }).limit(100).select("orderNumber status total currency items paidAt createdAt receiptEmail.status failureReason").lean();
  res.json({ orders });
}

/**
 * Used by the success page (which polls while the webhook is in flight). The licence key is only included once the order
 * is `paid` AND a licence exists, i.e. strictly after the provider's signed webhook was verified server-side.
 */
export async function getOrder(req: Request, res: Response) {
  const order = await Order.findOne({ orderNumber: String(req.params.orderNumber), user: req.user!.id }).lean();
  if (!order) throw ApiError.notFound("Order not found");
  let license = null; let payment = null;
  if (order.status === "paid" && order.fulfilledAt) {
    const [l, p] = await Promise.all([
      License.findOne({ order: order._id, orderItemIndex: 0 }).select("+keyEnc").populate("product", "name slug skuCode version deliveryType images").lean(),
      order.payment ? Payment.findById(order.payment).select("providerTransactionId paidAt invoiceNumber").lean() : null,
    ]);
    if (l) license = licenseView({ ...l, order: { orderNumber: order.orderNumber } }, l.keyEnc ? decryptKey(l.keyEnc) : undefined);
    if (p) payment = { transactionId: p.providerTransactionId, paidAt: p.paidAt, invoiceNumber: p.invoiceNumber };
  }
  res.json({
    order: { orderNumber: order.orderNumber, status: order.status, total: order.total, currency: order.currency, paidAt: order.paidAt, createdAt: order.createdAt, items: order.items, failureReason: order.failureReason, receiptEmailStatus: order.receiptEmail?.status },
    payment, license,
  });
}

export async function listLicenses(req: Request, res: Response) {
  const rows = await License.find({ user: req.user!.id }).sort({ createdAt: -1 }).populate("product", "name slug skuCode version deliveryType images").populate("order", "orderNumber").lean();
  res.json({ licenses: rows.map((l) => licenseView(l)) });
}

export async function revealKey(req: Request, res: Response) {
  const l = await License.findOne({ _id: req.params.id, user: req.user!.id }).select("+keyEnc status");
  if (!l?.keyEnc) throw ApiError.notFound("Licence not found");
  if (l.status === "revoked") throw ApiError.forbidden("This licence has been revoked.");
  res.json({ key: decryptKey(l.keyEnc) });
}

export async function access(req: Request, res: Response) {
  res.json(await unlockAccess(req.user!.id, String(req.params.id), meta(req)));
}

export async function downloadLink(req: Request, res: Response) {
  res.status(201).json(await issueDownloadLink(req.user!.id, String(req.params.id), meta(req)));
}

export async function myDownloads(req: Request, res: Response) {
  const rows = await Download.find({ user: req.user!.id, outcome: { $ne: "issued" } }).sort({ createdAt: -1 }).limit(50).populate("product", "name").select("version fileName downloadedAt outcome product createdAt").lean();
  res.json({ downloads: rows });
}

export async function streamDownload(req: Request, res: Response) {
  const file = await redeemDownload(req.user!.id, String(req.params.token));
  const name = safeFileName(file.fileName);
  res.setHeader("Cache-Control", "no-store");
  if (env.DOWNLOAD_MODE === "redirect" && !isLocalStorage()) return void res.redirect(302, await presignDownload(file.key, name));
  const obj = await getObjectStream(file.key);
  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (obj.size) res.setHeader("Content-Length", String(obj.size));
  await pipeline(obj.body, res).catch(() => { /* client aborted */ });
}

/* ---- Device activation, called by the installed product (no browser session) ---- */
async function findByKey(key: string) {
  const l = await License.findOne({ keyHash: hashLicenseKey(key) }).select("+keyHash");
  if (!l || !isUsable(l)) throw new ApiError(403, "This licence key is invalid, expired or revoked.");
  return l;
}

export async function activateDevice(req: Request, res: Response) {
  const { key, deviceId, deviceName, platform } = req.body;
  const l = await findByKey(key);
  const deviceHash = sha256(deviceId, String(l._id));
  const existing = await Activation.findOne({ license: l._id, deviceHash });
  if (existing?.status === "active") return void res.json({ ok: true, expiresAt: l.expiresAt, alreadyActive: true });

  const slot = await License.findOneAndUpdate({ _id: l._id, activationCount: { $lt: l.activationLimit } }, { $inc: { activationCount: 1 } });
  if (!slot) throw new ApiError(409, `This licence is already active on its maximum of ${l.activationLimit} device(s).`);
  try {
    if (existing) await Activation.updateOne({ _id: existing._id }, { status: "active", $unset: { deactivatedAt: 1 }, deviceName: deviceName ?? existing.deviceName, ip: req.ip });
    else await Activation.create({ license: l._id, user: l.user, product: l.product, deviceHash, deviceName, platform, ip: req.ip });
  } catch (e) { await License.updateOne({ _id: l._id }, { $inc: { activationCount: -1 } }); throw e; }
  res.status(201).json({ ok: true, expiresAt: l.expiresAt });
}

export async function validateDevice(req: Request, res: Response) {
  const { key, deviceId } = req.body;
  const l = await findByKey(key);
  const act = await Activation.findOne({ license: l._id, deviceHash: sha256(deviceId, String(l._id)), status: "active" });
  if (!act) throw new ApiError(403, "This device isn't activated for the licence.");
  res.json({ ok: true, expiresAt: l.expiresAt });
}
