export interface CheckoutInput {
  orderId: string;
  orderNumber: string;
  customerEmail: string;
  userId: string;
  currency: string;
  amount: number; // minor units
  productName: string;
  description: string;
  successUrl: string;
  cancelUrl: string;
}
export interface CheckoutSession { id: string; url: string }

/**
 * Provider-neutral webhook events. A provider adapter verifies the signature and maps its own payload to one of
 * these; the fulfilment service never sees provider-specific shapes. Add PayPal by implementing PaymentProvider.
 */
export type PaymentEvent =
  | { kind: "paid"; eventId: string; orderId: string; transactionId: string; amount: number; currency: string }
  | { kind: "failed"; eventId: string; orderId: string; reason: string }
  | { kind: "expired"; eventId: string; orderId: string }
  | { kind: "refunded"; eventId: string; transactionId: string; amountRefundedTotal: number; fullyRefunded: boolean }
  | { kind: "ignored"; eventId: string; type: string };

export type ProviderName = "stripe" | "paypal" | "test";

export interface PaymentProvider {
  readonly name: ProviderName;
  createCheckout(input: CheckoutInput): Promise<CheckoutSession>;
  /** Must throw WebhookSignatureError when the signature is missing or invalid. Never trusts the body without verifying it. */
  parseWebhook(rawBody: Buffer, signature: string | undefined): PaymentEvent;
}

export class WebhookSignatureError extends Error {}
export class ProviderNotConfiguredError extends Error {}
