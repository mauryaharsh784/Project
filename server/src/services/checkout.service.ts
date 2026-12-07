import { Order, Product, User } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { humanId } from "../utils/crypto.js";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { getProvider, ProviderNotConfiguredError } from "./payments/index.js";
import { resolveTerm } from "./pricing.service.js";
import { handlePaymentEvent } from "./fulfillment.service.js";

export async function createCheckout(userId: string, input: { product: string; months: number }) {
  const user = await User.findById(userId).select("email name emailVerified status");
  if (!user || user.status !== "active") throw ApiError.unauthorized();
  if (env.REQUIRE_VERIFIED_EMAIL_FOR_CHECKOUT === "true" && !user.emailVerified) throw ApiError.forbidden("Please verify your email address before purchasing.");

  const product = await Product.findOne({ slug: input.product, status: "active" });
  if (!product) throw ApiError.notFound("Product not found");

  // The only thing trusted from the browser is the product slug and the number of months; the price is re-derived here.
  const term = resolveTerm(product, input.months);

  const order = await Order.create({
    orderNumber: humanId("CYN"),
    user: user._id,
    items: [{ product: product._id, productName: product.name, skuCode: product.skuCode, unitAmount: term.amount, quantity: 1, durationMonths: term.months, durationLabel: term.label }],
    currency: term.currency,
    subtotal: term.amount,
    total: term.amount,
    provider: env.PAYMENT_MODE === "test" ? "test" : "stripe",
    status: "pending",
  });

  try {
    const session = await getProvider(order.provider as "stripe" | "test").createCheckout({
      orderId: String(order._id), orderNumber: order.orderNumber, customerEmail: user.email, userId: String(user._id),
      currency: term.currency, amount: term.amount, productName: `${product.name} — ${term.label}`,
      description: `${product.name} subscription, ${term.label}`,
      successUrl: `${env.CLIENT_URL}/checkout/success?order=${encodeURIComponent(order.orderNumber)}`,
      cancelUrl: `${env.CLIENT_URL}/checkout/cancelled?order=${encodeURIComponent(order.orderNumber)}`,
    });
    order.stripeCheckoutSessionId = session.id;
    await order.save();
    return { url: session.url, orderNumber: order.orderNumber, mode: env.PAYMENT_MODE };
  } catch (e) {
    await Order.updateOne({ _id: order._id }, { status: "failed", failureReason: "Could not start checkout" });
    logger.error("checkout session failed", { orderNumber: order.orderNumber, error: String(e) });
    if (e instanceof ProviderNotConfiguredError) throw new ApiError(503, "Payments aren't configured on this server yet.");
    throw new ApiError(502, "We couldn't start the payment. Nothing was charged. Please try again.");
  }
}

/**
 * TEST MODE ONLY: marks the signed-in user's pending order as paid by feeding the normal fulfilment path a "paid" event
 * for exactly the amount we priced. Everything after this (payment row, licence, receipt) is the real code.
 */
export async function completeTestPayment(userId: string, orderNumber: string) {
  if (env.PAYMENT_MODE !== "test") throw ApiError.notFound("Not found");
  const order = await Order.findOne({ orderNumber, user: userId, provider: "test" });
  if (!order) throw ApiError.notFound("Order not found");
  if (order.status === "paid") return { orderNumber: order.orderNumber, status: "paid" as const };
  if (order.status !== "pending") throw ApiError.badRequest("This order can no longer be paid.");
  await handlePaymentEvent({ kind: "paid", eventId: `evt_test_${order._id}`, orderId: String(order._id), transactionId: `test_${order.orderNumber}`, amount: order.total, currency: order.currency }, "test");
  return { orderNumber: order.orderNumber, status: "paid" as const };
}
