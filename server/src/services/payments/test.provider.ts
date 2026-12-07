import { randomBytes } from "node:crypto";
import { env } from "../../config/env.js";
import { ProviderNotConfiguredError, WebhookSignatureError, type CheckoutInput, type PaymentProvider } from "./types.js";

/**
 * Demo payment provider for testing the whole buy -> licence -> download flow WITHOUT Stripe. No money moves.
 * Enabled only with PAYMENT_MODE=test, which the server refuses to start with in production.
 * "Checkout" is a page on our own site (/checkout/test) whose Pay button calls POST /api/checkout/test-pay.
 */
export const testProvider: PaymentProvider = {
  name: "test",
  async createCheckout(i: CheckoutInput) {
    if (env.PAYMENT_MODE !== "test") throw new ProviderNotConfiguredError("Test payments are disabled (PAYMENT_MODE is not 'test').");
    return { id: `test_${randomBytes(8).toString("hex")}`, url: `/checkout/test?order=${encodeURIComponent(i.orderNumber)}` };
  },
  parseWebhook() {
    // There is no external webhook in test mode; nothing can be trusted from the network.
    throw new WebhookSignatureError("The test provider has no webhooks.");
  },
};
