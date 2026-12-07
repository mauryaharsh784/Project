import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import Stripe from "stripe";

const handle = vi.hoisted(() => vi.fn(async () => ({ handled: "fulfilled" })));
vi.mock("../src/services/fulfillment.service.js", async (orig) => ({ ...(await orig<typeof import("../src/services/fulfillment.service.js")>()), handlePaymentEvent: handle }));

import { createApp } from "../src/app.js";
import { stripeProvider } from "../src/services/payments/stripe.provider.js";

const app = createApp();
const SECRET = "whsec_test_secret_for_unit_tests";
const sign = (payload: string, secret = SECRET) => Stripe.webhooks.generateTestHeaderString({ payload, secret });
afterEach(() => handle.mockClear());

const session = (over: Record<string, unknown> = {}) => ({
  id: "evt_1", object: "event", type: "checkout.session.completed",
  data: { object: { id: "cs_test_1", object: "checkout.session", payment_status: "paid", payment_intent: "pi_123", amount_total: 4500, currency: "usd", client_reference_id: "65a000000000000000000001", metadata: { orderId: "65a000000000000000000001" }, ...over } },
});
const post = (body: string, sig?: string) => {
  const r = request(app).post("/api/webhooks/stripe").set("Content-Type", "application/json");
  if (sig) r.set("Stripe-Signature", sig);
  return r.send(body);
};

describe("Stripe webhook", () => {
  it("rejects a request with no signature", async () => {
    expect((await post(JSON.stringify(session()))).status).toBe(400);
    expect(handle).not.toHaveBeenCalled();
  });
  it("rejects a forged signature and a tampered body", async () => {
    const body = JSON.stringify(session());
    expect((await post(body, sign(body, "whsec_wrong"))).status).toBe(400);
    const good = sign(body);
    expect((await post(body.replace("4500", "1"), good)).status).toBe(400);
    expect(handle).not.toHaveBeenCalled();
  });
  it("accepts a correctly signed payment and passes a normalised event to fulfilment", async () => {
    const body = JSON.stringify(session());
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect(handle).toHaveBeenCalledWith({ kind: "paid", eventId: "evt_1", orderId: "65a000000000000000000001", transactionId: "pi_123", amount: 4500, currency: "USD" }, "stripe");
  });
  it("does not treat an unpaid (delayed-method) session as a payment", async () => {
    const body = JSON.stringify(session({ payment_status: "unpaid" }));
    expect((await post(body, sign(body))).status).toBe(200);
    expect(handle).toHaveBeenCalledWith(expect.objectContaining({ kind: "ignored" }), "stripe");
  });
  it("maps expiry, async failure and refunds", () => {
    const parse = (e: object) => { const b = Buffer.from(JSON.stringify(e)); return stripeProvider.parseWebhook(b, sign(b.toString())); };
    expect(parse({ ...session(), id: "e2", type: "checkout.session.expired" })).toMatchObject({ kind: "expired", orderId: "65a000000000000000000001" });
    expect(parse({ ...session(), id: "e3", type: "checkout.session.async_payment_failed" })).toMatchObject({ kind: "failed" });
    expect(parse({ id: "e4", object: "event", type: "charge.refunded", data: { object: { id: "ch_1", payment_intent: "pi_123", amount_refunded: 4500, refunded: true } } }))
      .toEqual({ kind: "refunded", eventId: "e4", transactionId: "pi_123", amountRefundedTotal: 4500, fullyRefunded: true });
    expect(parse({ id: "e5", object: "event", type: "customer.created", data: { object: {} } })).toMatchObject({ kind: "ignored" });
  });
  it("returns 5xx when processing fails so Stripe retries", async () => {
    handle.mockRejectedValueOnce(new Error("db down"));
    const body = JSON.stringify(session());
    expect((await post(body, sign(body))).status).toBe(500);
  });
});
