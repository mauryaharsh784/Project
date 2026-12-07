import { Types } from "mongoose";
import { License, Order, Payment, Product, User } from "../models/index.js";
import { logger } from "../utils/logger.js";
import { humanId } from "../utils/crypto.js";
import { addMonths, daysBetween, durationLabel } from "../utils/dates.js";
import { decryptKey, encryptKey, generateLicenseKey, hashLicenseKey, keyLast4 } from "../utils/licenseKey.js";
import { sendMail } from "./email.service.js";
import { receiptEmail } from "./email.templates.js";
import { legacyMonths } from "./pricing.service.js";
import type { PaymentEvent, ProviderName } from "./payments/types.js";

type Paid = Extract<PaymentEvent, { kind: "paid" }>;

/**
 * Entry point for every verified provider event. Every step is idempotent and safe to re-run, because Stripe retries
 * webhooks and a crash can occur between any two steps (Mongo standalone has no transactions):
 *   payment  -> unique (provider, transactionId)    licence -> unique (order, orderItemIndex)    email -> atomic claim + Resend idempotency key
 */
export async function handlePaymentEvent(ev: PaymentEvent, provider: ProviderName): Promise<{ handled: string }> {
  switch (ev.kind) {
    case "paid": return fulfil(ev, provider);
    case "failed":
      await Order.updateOne({ _id: ev.orderId, status: "pending" }, { status: "failed", failureReason: ev.reason });
      return { handled: "failed" };
    case "expired":
      await Order.updateOne({ _id: ev.orderId, status: "pending" }, { status: "cancelled", failureReason: "Checkout session expired" });
      return { handled: "expired" };
    case "refunded": return refund(ev, provider);
    default: return { handled: `ignored:${ev.type}` };
  }
}

async function fulfil(ev: Paid, provider: ProviderName) {
  if (!Types.ObjectId.isValid(ev.orderId)) { logger.error("paid event with bad order id", { orderId: ev.orderId }); return { handled: "bad-order-id" }; }
  const order = await Order.findById(ev.orderId);
  if (!order || order.provider !== provider) { logger.error("paid event for unknown order", { orderId: ev.orderId, eventId: ev.eventId }); return { handled: "unknown-order" }; }

  // Never trust the metadata alone: the amount and currency the provider actually collected must equal what we priced.
  if (ev.amount !== order.total || ev.currency !== order.currency) {
    logger.error("PAYMENT MISMATCH - not fulfilling", { order: order.orderNumber, expected: order.total, got: ev.amount, currency: ev.currency });
    await Order.updateOne({ _id: order._id, status: { $in: ["pending", "failed"] } }, { status: "failed", failureReason: "Amount mismatch; manual review required" });
    return { handled: "amount-mismatch" };
  }
  if (order.status === "refunded" || order.status === "partially_refunded") return { handled: "already-refunded" };

  const now = new Date();
  const payment = await Payment.findOneAndUpdate(
    { provider, providerTransactionId: ev.transactionId },
    { $setOnInsert: { order: order._id, user: order.user, provider, providerTransactionId: ev.transactionId, providerEventId: ev.eventId, amount: ev.amount, currency: ev.currency, status: "succeeded", paidAt: now, invoiceNumber: humanId("INV") } },
    { upsert: true, new: true },
  );

  await Order.updateOne(
    { _id: order._id, status: { $in: ["pending", "failed", "cancelled"] } },
    { status: "paid", paidAt: payment.paidAt, payment: payment._id, $unset: { failureReason: 1 } },
  );

  const startsAt = payment.paidAt ?? now; // stored once, so a retried webhook reproduces identical dates
  for (let i = 0; i < order.items.length; i++) {
    const item = order.items[i];
    const product = await Product.findById(item.product).select("skuCode activationLimit licenseDurationDays");
    if (!product) { logger.error("licence skipped: product missing", { order: order.orderNumber }); continue; }
    const months = item.durationMonths ?? legacyMonths(product.licenseDurationDays);
    const expiresAt = addMonths(startsAt, months);
    for (let attempt = 0; attempt < 3; attempt++) {
      const key = generateLicenseKey(product.skuCode);
      try {
        await License.updateOne(
          { order: order._id, orderItemIndex: i },
          { $setOnInsert: {
            order: order._id, orderItemIndex: i, user: order.user, product: product._id, payment: payment._id, paymentTransactionId: ev.transactionId,
            keyHash: hashLicenseKey(key), keyLast4: keyLast4(key), keyEnc: encryptKey(key),
            status: "active", durationMonths: months, durationDays: daysBetween(startsAt, expiresAt), activationLimit: product.activationLimit,
            startsAt, activatedAt: startsAt, purchasedAt: startsAt, expiresAt,
          } },
          { upsert: true },
        );
        break;
      } catch (e) {
        if ((e as { code?: number }).code === 11000 && attempt < 2) continue; // astronomically unlikely keyHash collision: draw a new key
        throw e;
      }
    }
  }
  await Order.updateOne({ _id: order._id, fulfilledAt: null }, { fulfilledAt: new Date() });

  // A mail problem must never undo or block the purchase; it is recorded and retried by the sweeper.
  await sendReceiptOnce(String(order._id)).catch((e) => logger.error("receipt email error", { order: order.orderNumber, error: String(e) }));
  return { handled: "fulfilled" };
}

/** Sends the receipt + licence email at most once per order, even under concurrent webhook retries. */
export async function sendReceiptOnce(orderId: string, opts: { force?: boolean } = {}): Promise<"sent" | "skipped" | "failed"> {
  const now = new Date();
  if (opts.force) await Order.updateOne({ _id: orderId, "receiptEmail.status": "sent" }, { "receiptEmail.status": "pending" }); // admin "resend"
  const claimed = await Order.findOneAndUpdate(
    { _id: orderId, status: "paid", fulfilledAt: { $ne: null }, $or: [
      { "receiptEmail.status": { $in: ["pending", "failed"] } },
      { "receiptEmail.status": "sending", "receiptEmail.lockedUntil": { $lt: now } },
    ] },
    { $set: { "receiptEmail.status": "sending", "receiptEmail.lockedUntil": new Date(now.getTime() + 2 * 60_000) }, $inc: { "receiptEmail.attempts": 1 } },
    { new: true },
  );
  if (!claimed) return "skipped";

  try {
    const [user, payment, license] = await Promise.all([
      User.findById(claimed.user).select("name email"),
      Payment.findById(claimed.payment),
      License.findOne({ order: claimed._id, orderItemIndex: 0 }).select("+keyEnc expiresAt purchasedAt product durationMonths"),
    ]);
    const product = license ? await Product.findById(license.product).select("deliveryType") : null;
    if (!user || !payment || !license?.keyEnc || !product) throw new Error("Order is missing data needed for the receipt");
    const item = claimed.items[0];
    const mail = receiptEmail({
      customerName: user.name, orderNumber: claimed.orderNumber, productName: item.productName,
      durationLabel: item.durationLabel ?? durationLabel(license.durationMonths ?? 12), amount: claimed.total, currency: claimed.currency,
      transactionId: payment.providerTransactionId, purchasedAt: license.purchasedAt ?? payment.paidAt ?? new Date(), expiresAt: license.expiresAt,
      licenseKey: decryptKey(license.keyEnc), deliveryType: product.deliveryType,
    });
    const { id } = await sendMail(user.email, mail, { devConsole: true, idempotencyKey: opts.force ? `receipt-${claimed._id}-r${claimed.receiptEmail?.attempts ?? 0}` : `receipt-${claimed._id}` });
    await Order.updateOne({ _id: claimed._id }, { $set: { "receiptEmail.status": "sent", "receiptEmail.sentAt": new Date(), "receiptEmail.providerId": id }, $unset: { "receiptEmail.lockedUntil": 1, "receiptEmail.lastError": 1 } });
    return "sent";
  } catch (e) {
    await Order.updateOne({ _id: claimed._id }, { $set: { "receiptEmail.status": "failed", "receiptEmail.lastError": String(e instanceof Error ? e.message : e).slice(0, 300) }, $unset: { "receiptEmail.lockedUntil": 1 } });
    logger.error("receipt email failed", { order: claimed.orderNumber, error: String(e) });
    return "failed";
  }
}

async function refund(ev: Extract<PaymentEvent, { kind: "refunded" }>, provider: ProviderName) {
  const payment = await Payment.findOne({ provider, providerTransactionId: ev.transactionId });
  if (!payment) return { handled: "refund-unknown-payment" };
  const already = payment.refunds.reduce((s, r) => s + r.amount, 0);
  const delta = ev.amountRefundedTotal - already;
  if (delta <= 0 || payment.refunds.some((r) => r.providerRefundId === ev.eventId)) return { handled: "refund-duplicate" };
  const status = ev.fullyRefunded ? "refunded" : "partially_refunded";
  await Payment.updateOne({ _id: payment._id, "refunds.providerRefundId": { $ne: ev.eventId } }, { status, $push: { refunds: { providerRefundId: ev.eventId, amount: delta, reason: "Refunded via payment provider" } } });
  await Order.updateOne({ _id: payment.order }, { status });
  if (ev.fullyRefunded) {
    await License.updateMany({ order: payment.order, status: { $ne: "revoked" } }, { status: "revoked", revokedAt: new Date(), revokedReason: "Payment refunded" });
  }
  return { handled: status };
}

