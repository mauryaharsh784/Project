import { afterEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";

const sendMail = vi.hoisted(() => vi.fn(async () => ({ id: "re_123" })));
vi.mock("../src/services/email.service.js", () => ({ sendMail, emailConfigured: () => true }));

import { License, Order, Payment, Product, User } from "../src/models/index.js";
import { handlePaymentEvent, sendReceiptOnce } from "../src/services/fulfillment.service.js";
import { addMonths } from "../src/utils/dates.js";
import { decryptKey, hashLicenseKey } from "../src/utils/licenseKey.js";

afterEach(() => { vi.restoreAllMocks(); sendMail.mockClear(); });

const oid = () => new Types.ObjectId();
const orderId = oid(), userId = oid(), productId = oid();
const paidAt = new Date("2026-11-29T12:00:00Z");
const order = (over = {}) => ({ _id: orderId, orderNumber: "CYN-1", user: userId, provider: "stripe", total: 4500, currency: "USD", status: "pending",
  items: [{ product: productId, productName: "Cyantra SiteGuard", skuCode: "SITE", unitAmount: 4500, quantity: 1, durationMonths: 6, durationLabel: "6 months" }], ...over });
const paid = { kind: "paid" as const, eventId: "evt_1", orderId: String(orderId), transactionId: "pi_1", amount: 4500, currency: "USD" };

function arrange(orderDoc = order()) {
  vi.spyOn(Order, "findById").mockResolvedValue(orderDoc as never);
  const payment = vi.spyOn(Payment, "findOneAndUpdate").mockResolvedValue({ _id: oid(), paidAt, providerTransactionId: "pi_1" } as never);
  const orderUpdate = vi.spyOn(Order, "updateOne").mockResolvedValue({} as never);
  vi.spyOn(Product, "findById").mockReturnValue({ select: async () => ({ _id: productId, skuCode: "SITE", activationLimit: 3, licenseDurationDays: 365 }) } as never);
  const licence = vi.spyOn(License, "updateOne").mockResolvedValue({} as never);
  vi.spyOn(Order, "findOneAndUpdate").mockResolvedValue(null as never); // receipt already claimed elsewhere
  return { payment, orderUpdate, licence };
}

describe("fulfilment", () => {
  it("issues exactly one licence with backend-computed dates, hashed + encrypted key, linked to order/payment", async () => {
    const { licence, payment } = arrange();
    expect(await handlePaymentEvent(paid, "stripe")).toEqual({ handled: "fulfilled" });
    expect(licence).toHaveBeenCalledTimes(1);
    const [filter, update, opts] = licence.mock.calls[0] as unknown as [any, any, any];
    expect(filter).toEqual({ order: orderId, orderItemIndex: 0 }); // unique key => a retry cannot create a second licence
    expect(opts).toEqual({ upsert: true });
    const doc = update.$setOnInsert;
    expect(doc.expiresAt).toEqual(addMonths(paidAt, 6));
    expect(doc).toMatchObject({ durationMonths: 6, status: "active", user: userId, product: productId, paymentTransactionId: "pi_1", purchasedAt: paidAt, startsAt: paidAt, activationLimit: 3 });
    const key = decryptKey(doc.keyEnc);
    expect(key).toMatch(/^CYAN-SITE-/);
    expect(doc.keyHash).toBe(hashLicenseKey(key));
    expect(JSON.stringify(doc)).not.toContain(key.replace(/-/g, "").slice(8)); // raw key is not stored in clear
    // Payment is upserted by provider transaction id so a replay cannot double-record
    expect(payment.mock.calls[0][0]).toEqual({ provider: "stripe", providerTransactionId: "pi_1" });
  });
  it("is safe to run twice: same inputs produce the same filter and the same expiry", async () => {
    const { licence } = arrange();
    await handlePaymentEvent(paid, "stripe");
    await handlePaymentEvent(paid, "stripe");
    const [a, b] = licence.mock.calls.map((c) => ({ f: c[0], e: (c[1] as any).$setOnInsert.expiresAt }));
    expect(a.f).toEqual(b.f);
    expect(a.e).toEqual(b.e);
  });
  it.each([[1], [12], [24]])("computes a %i-month expiry", async (m) => {
    const { licence } = arrange(order({ items: [{ ...order().items[0], durationMonths: m }] }));
    await handlePaymentEvent(paid, "stripe");
    expect((licence.mock.calls[0][1] as any).$setOnInsert.expiresAt).toEqual(addMonths(paidAt, m));
  });
  it("refuses to fulfil when the amount or currency collected differs from the order", async () => {
    const { licence, orderUpdate } = arrange();
    expect(await handlePaymentEvent({ ...paid, amount: 100 }, "stripe")).toEqual({ handled: "amount-mismatch" });
    expect(await handlePaymentEvent({ ...paid, currency: "EUR" }, "stripe")).toEqual({ handled: "amount-mismatch" });
    expect(licence).not.toHaveBeenCalled();
    expect(orderUpdate.mock.calls[0][1]).toMatchObject({ status: "failed" });
  });
  it("ignores events for unknown orders and for the wrong provider", async () => {
    const { licence } = arrange();
    vi.spyOn(Order, "findById").mockResolvedValue(null as never);
    expect(await handlePaymentEvent(paid, "stripe")).toEqual({ handled: "unknown-order" });
    vi.spyOn(Order, "findById").mockResolvedValue(order({ provider: "paypal" }) as never);
    expect(await handlePaymentEvent(paid, "stripe")).toEqual({ handled: "unknown-order" });
    expect(licence).not.toHaveBeenCalled();
  });
  it("does not fulfil an order that was already refunded", async () => {
    const { licence } = arrange(order({ status: "refunded" }));
    expect(await handlePaymentEvent(paid, "stripe")).toEqual({ handled: "already-refunded" });
    expect(licence).not.toHaveBeenCalled();
  });
  it("a failed/expired event only affects pending orders", async () => {
    const upd = vi.spyOn(Order, "updateOne").mockResolvedValue({} as never);
    await handlePaymentEvent({ kind: "failed", eventId: "e", orderId: String(orderId), reason: "x" }, "stripe");
    await handlePaymentEvent({ kind: "expired", eventId: "e", orderId: String(orderId) }, "stripe");
    expect(upd.mock.calls.map((c) => (c[0] as any).status)).toEqual(["pending", "pending"]);
  });
  it("a full refund revokes the order's licences", async () => {
    vi.spyOn(Payment, "findOne").mockResolvedValue({ _id: oid(), order: orderId, refunds: [] } as never);
    vi.spyOn(Payment, "updateOne").mockResolvedValue({} as never);
    vi.spyOn(Order, "updateOne").mockResolvedValue({} as never);
    const revoke = vi.spyOn(License, "updateMany").mockResolvedValue({} as never);
    await handlePaymentEvent({ kind: "refunded", eventId: "e9", transactionId: "pi_1", amountRefundedTotal: 4500, fullyRefunded: true }, "stripe");
    expect(revoke.mock.calls[0][1]).toMatchObject({ status: "revoked" });
  });
});

describe("receipt email de-duplication", () => {
  const claimedOrder = { _id: orderId, orderNumber: "CYN-1", user: userId, payment: oid(), total: 4500, currency: "USD", items: order().items, receiptEmail: { attempts: 1 } };
  const arrangeMail = (claim: unknown) => {
    vi.spyOn(Order, "findOneAndUpdate").mockResolvedValue(claim as never);
    vi.spyOn(User, "findById").mockReturnValue({ select: async () => ({ name: "Ada", email: "ada@example.com" }) } as never);
    vi.spyOn(Payment, "findById").mockResolvedValue({ providerTransactionId: "pi_1", paidAt } as never);
    vi.spyOn(License, "findOne").mockReturnValue({ select: async () => ({ product: productId, keyEnc: "x", expiresAt: new Date(), purchasedAt: paidAt, durationMonths: 6 }) } as never);
    vi.spyOn(Product, "findById").mockReturnValue({ select: async () => ({ deliveryType: "download" }) } as never);
    return vi.spyOn(Order, "updateOne").mockResolvedValue({} as never);
  };
  it("sends nothing when another worker/retry already claimed or sent the receipt", async () => {
    arrangeMail(null);
    expect(await sendReceiptOnce(String(orderId))).toBe("skipped");
    expect(sendMail).not.toHaveBeenCalled();
  });
  it("claim query only matches pending/failed (or stale 'sending') receipts of fulfilled, paid orders", async () => {
    arrangeMail(null);
    await sendReceiptOnce(String(orderId));
    const q = (Order.findOneAndUpdate as any).mock.calls[0][0];
    expect(q.status).toBe("paid");
    expect(q.fulfilledAt).toEqual({ $ne: null });
    expect(JSON.stringify(q.$or)).toContain("pending");
    expect(JSON.stringify(q.$or)).not.toContain('"sent"');
  });
  it("records failure (and can be retried) when the provider errors, without throwing", async () => {
    const upd = arrangeMail(claimedOrder);
    const { encryptKey } = await import("../src/utils/licenseKey.js");
    vi.spyOn(License, "findOne").mockReturnValue({ select: async () => ({ product: productId, keyEnc: encryptKey("CYAN-SITE-AAAA-BBBB-CCCC"), expiresAt: new Date(), purchasedAt: paidAt, durationMonths: 6 }) } as never);
    sendMail.mockRejectedValueOnce(new Error("resend down"));
    expect(await sendReceiptOnce(String(orderId))).toBe("failed");
    expect(JSON.stringify(upd.mock.calls.at(-1)![1])).toContain("failed");
  });
  it("sends once with an idempotency key and the licence code", async () => {
    const upd = arrangeMail(claimedOrder);
    const { encryptKey } = await import("../src/utils/licenseKey.js");
    vi.spyOn(License, "findOne").mockReturnValue({ select: async () => ({ product: productId, keyEnc: encryptKey("CYAN-SITE-AAAA-BBBB-CCCC"), expiresAt: new Date("2027-05-29"), purchasedAt: paidAt, durationMonths: 6 }) } as never);
    expect(await sendReceiptOnce(String(orderId))).toBe("sent");
    expect(sendMail).toHaveBeenCalledTimes(1);
    const [to, mail, opts] = sendMail.mock.calls[0] as unknown as [string, any, any];
    expect(to).toBe("ada@example.com");
    expect(opts.idempotencyKey).toBe(`receipt-${orderId}`);
    for (const needle of ["CYAN-SITE-AAAA-BBBB-CCCC", "CYN-1", "pi_1", "Cyantra SiteGuard", "6 months", "$45.00", "Paid"]) expect(mail.html).toContain(needle);
    expect(JSON.stringify(upd.mock.calls.at(-1)![1])).toContain('"receiptEmail.status":"sent"');
  });
});
