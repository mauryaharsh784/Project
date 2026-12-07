import { Schema, model, Types, type InferSchemaType } from "mongoose";

const refundSchema = new Schema(
  {
    providerRefundId: { type: String, required: true },
    amount: { type: Number, required: true, min: 1 },
    reason: { type: String, trim: true, maxlength: 500 },
    issuedBy: { type: Types.ObjectId, ref: "User" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const paymentSchema = new Schema(
  {
    order: { type: Types.ObjectId, ref: "Order", required: true, index: true },
    user: { type: Types.ObjectId, ref: "User", required: true, index: true },
    provider: { type: String, enum: ["stripe", "paypal", "test"], required: true },
    /** Stripe PaymentIntent id / PayPal capture id. Unique per provider so replayed webhooks cannot double-process. */
    providerTransactionId: { type: String, required: true },
    /** Webhook event id that created this record (idempotency evidence). */
    providerEventId: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, uppercase: true, match: /^[A-Z]{3}$/ },
    status: { type: String, enum: ["succeeded", "failed", "refunded", "partially_refunded"], required: true, index: true },
    failureReason: { type: String, maxlength: 500 },
    invoiceNumber: { type: String, unique: true, sparse: true },
    refunds: { type: [refundSchema], default: [] },
    paidAt: Date,
  },
  { timestamps: true },
);

paymentSchema.index({ provider: 1, providerTransactionId: 1 }, { unique: true });
paymentSchema.index({ provider: 1, providerEventId: 1 }, { unique: true });

export type PaymentDoc = InferSchemaType<typeof paymentSchema>;
export const Payment = model("Payment", paymentSchema);
