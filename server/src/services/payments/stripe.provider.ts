import Stripe from "stripe";
import { env } from "../../config/env.js";
import { WebhookSignatureError, ProviderNotConfiguredError, type CheckoutInput, type PaymentEvent, type PaymentProvider } from "./types.js";

let client: Stripe | null = null;
function stripe(): Stripe {
  if (!env.STRIPE_SECRET_KEY) throw new ProviderNotConfiguredError("Stripe is not configured (STRIPE_SECRET_KEY is empty).");
  return (client ??= new Stripe(env.STRIPE_SECRET_KEY, { maxNetworkRetries: 2, timeout: 20_000 }));
}

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id);

export const stripeProvider: PaymentProvider = {
  name: "stripe",

  async createCheckout(i: CheckoutInput) {
    const session = await stripe().checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: i.orderId,
        customer_email: i.customerEmail,
        line_items: [{
          quantity: 1,
          price_data: { currency: i.currency.toLowerCase(), unit_amount: i.amount, product_data: { name: i.productName, description: i.description } },
        }],
        metadata: { orderId: i.orderId, orderNumber: i.orderNumber, userId: i.userId },
        payment_intent_data: { metadata: { orderId: i.orderId, orderNumber: i.orderNumber }, description: `${i.productName} — ${i.orderNumber}` },
        success_url: i.successUrl,
        cancel_url: i.cancelUrl,
        expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      },
      { idempotencyKey: `checkout-${i.orderNumber}` },
    );
    if (!session.url) throw new Error("Stripe did not return a checkout URL.");
    return { id: session.id, url: session.url };
  },

  parseWebhook(raw: Buffer, signature: string | undefined): PaymentEvent {
    if (!env.STRIPE_WEBHOOK_SECRET) throw new ProviderNotConfiguredError("STRIPE_WEBHOOK_SECRET is empty.");
    if (!signature) throw new WebhookSignatureError("Missing Stripe-Signature header.");
    let event: Stripe.Event;
    try {
      event = Stripe.webhooks.constructEvent(raw, signature, env.STRIPE_WEBHOOK_SECRET);
    } catch (e) {
      throw new WebhookSignatureError(e instanceof Error ? e.message : "Invalid signature");
    }

    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const s = event.data.object as Stripe.Checkout.Session;
        // For delayed methods "completed" arrives unpaid; wait for async_payment_succeeded.
        if (s.payment_status !== "paid") return { kind: "ignored", eventId: event.id, type: `${event.type}:${s.payment_status}` };
        const orderId = s.metadata?.orderId ?? s.client_reference_id;
        if (!orderId || s.amount_total == null || !s.currency) return { kind: "ignored", eventId: event.id, type: `${event.type}:incomplete` };
        return { kind: "paid", eventId: event.id, orderId, transactionId: idOf(s.payment_intent) ?? s.id, amount: s.amount_total, currency: s.currency.toUpperCase() };
      }
      case "checkout.session.async_payment_failed": {
        const s = event.data.object as Stripe.Checkout.Session;
        const orderId = s.metadata?.orderId ?? s.client_reference_id;
        return orderId ? { kind: "failed", eventId: event.id, orderId, reason: "Payment failed" } : { kind: "ignored", eventId: event.id, type: event.type };
      }
      case "checkout.session.expired": {
        const s = event.data.object as Stripe.Checkout.Session;
        const orderId = s.metadata?.orderId ?? s.client_reference_id;
        return orderId ? { kind: "expired", eventId: event.id, orderId } : { kind: "ignored", eventId: event.id, type: event.type };
      }
      case "charge.refunded": {
        const c = event.data.object as Stripe.Charge;
        const tx = idOf(c.payment_intent);
        return tx ? { kind: "refunded", eventId: event.id, transactionId: tx, amountRefundedTotal: c.amount_refunded, fullyRefunded: c.refunded } : { kind: "ignored", eventId: event.id, type: event.type };
      }
      default:
        return { kind: "ignored", eventId: event.id, type: event.type };
    }
  },
};
