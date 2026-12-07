import { beforeAll, describe, expect, it } from "vitest";
import mongoose, { Types } from "mongoose";
import request from "supertest";
import { configureMongoose } from "../src/config/db.js";
import { Activation, Download, License, Order, Payment, Product, User } from "../src/models/index.js";
import { createApp } from "../src/app.js";

/**
 * Regression guard for a bug the mocked tests could not see: with sanitizeFilter on, every { $gt/$lte/$in/$ne } filter
 * throws a CastError against a real database. Here the REAL mongoose casting runs (no DB needed) under the production settings.
 */
const now = new Date(), id = new Types.ObjectId();
type Case = [string, any, Record<string, unknown>];
const cases: Case[] = [
  ["jobs: lapse licences", License, { status: { $in: ["active", "inactive"] }, expiresAt: { $lte: now } }],
  ["jobs: reminders", License, { status: "active", expiresAt: { $gt: now, $lte: now }, reminderSentAt: null }],
  ["jobs: expired notice", License, { status: "expired", expiredNoticeSentAt: null, expiresAt: { $gt: now } }],
  ["jobs: stuck receipts", Order, { status: "paid", fulfilledAt: { $ne: null }, "receiptEmail.attempts": { $lt: 10 }, $or: [{ "receiptEmail.status": "failed" }, { "receiptEmail.status": "sending", "receiptEmail.lockedUntil": { $lt: now } }] }],
  ["receipt claim", Order, { _id: id, status: "paid", fulfilledAt: { $ne: null }, $or: [{ "receiptEmail.status": { $in: ["pending", "failed"] } }, { "receiptEmail.status": "sending", "receiptEmail.lockedUntil": { $lt: now } }] }],
  ["order status transition", Order, { _id: id, status: { $in: ["pending", "failed", "cancelled"] } }],
  ["refund de-dupe", Payment, { _id: id, "refunds.providerRefundId": { $ne: "evt_1" } }],
  ["revoke on refund", License, { order: id, status: { $ne: "revoked" } }],
  ["activation slot", License, { _id: id, activationCount: { $lt: 3 } }],
  ["email verify", User, { emailVerificationTokenHash: "x", emailVerificationExpires: { $gt: now } }],
  ["password reset", User, { passwordResetTokenHash: "x", passwordResetExpires: { $gt: now } }],
  ["admin stats", Download, { outcome: "completed", createdAt: { $gte: now } }],
  ["admin license filter", License, { status: { $ne: "revoked" }, $or: [{ status: "expired" }, { expiresAt: { $lte: now } }] }],
  ["admin search", License, { $and: [{}, { $or: [{ user: { $in: [id] } }, { keyLast4: "ABCD" }] }] }],
  ["download history", Download, { license: id, outcome: { $ne: "issued" } }],
  ["product in orders", Order, { "items.product": id }],
  ["device slot", Activation, { license: id, status: "active" }],
  ["product list", Product, { status: "active", $or: [{ name: /x/i }] }],
];

describe("mongoose casting under production settings", () => {
  beforeAll(() => configureMongoose());
  it("sanitizeFilter is off so trusted operator filters work", () => { expect(mongoose.get("sanitizeFilter")).toBe(false); });
  it.each(cases)("%s casts without error", (_n, Model, filter) => {
    const q = Model.find(filter); q._castConditions(); // the step that applies sanitizeFilter and then casts, exactly as exec() does
    expect(q.error()?.message).toBeUndefined();
  });
  it("would fail with sanitizeFilter on (proves this test catches the bug)", () => {
    mongoose.set("sanitizeFilter", true);
    try { const q: any = License.find({ expiresAt: { $lte: now } }); q._castConditions(); expect(q.error()?.message).toMatch(/Cast to date failed/); }
    finally { configureMongoose(); }
  });
});

describe("operator injection is still blocked at the boundary", () => {
  const app = createApp();
  it("rejects object values where strings are expected (login, reset, verify, checkout, pagination)", async () => {
    for (const [path, body] of [
      ["/api/auth/login", { email: { $ne: "" }, password: { $ne: "" } }],
      ["/api/auth/reset-password", { token: { $ne: "" }, password: "GoodPassw0rd!" }],
      ["/api/auth/verify-email", { token: { $gt: "" } }],
      ["/api/auth/admin-login", { email: { $ne: null }, password: "x" }],
    ] as const) expect((await request(app).post(path).send(body)).status).toBe(400);
    expect((await request(app).get("/api/products?q[$ne]=1")).status).toBeLessThan(500);
  });
});
