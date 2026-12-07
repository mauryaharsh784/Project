import { Schema, model, Types, type InferSchemaType } from "mongoose";

const itemSchema = new Schema(
  {
    product: { type: Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true },
    skuCode: { type: String, required: true },
    unitAmount: { type: Number, required: true, min: 0, validate: Number.isInteger },
    quantity: { type: Number, required: true, min: 1, max: 100, default: 1, validate: Number.isInteger },
    /** Purchased term. Absent on legacy rows, which fall back to the product's licenseDurationDays. */
    durationMonths: { type: Number, min: 1, max: 120, validate: Number.isInteger },
    durationLabel: { type: String, maxlength: 60 },
  },
  { _id: false },
);

const emailStatusSchema = new Schema(
  {
    status: { type: String, enum: ["pending", "sending", "sent", "failed"], default: "pending" },
    attempts: { type: Number, default: 0 },
    lockedUntil: Date,
    sentAt: Date,
    providerId: String,
    lastError: { type: String, maxlength: 300 },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: Types.ObjectId, ref: "User", required: true, index: true },
    items: { type: [itemSchema], validate: [(v: unknown[]) => v.length > 0, "Order needs at least one item"] },
    currency: { type: String, required: true, uppercase: true, match: /^[A-Z]{3}$/ },
    /** Minor units. Always computed server-side from Product prices, never from the client. */
    subtotal: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled", "refunded", "partially_refunded"],
      default: "pending",
      index: true,
    },
    provider: { type: String, enum: ["stripe", "paypal", "test"], required: true },
    stripeCheckoutSessionId: { type: String, unique: true, sparse: true },
    paypalOrderId: { type: String, unique: true, sparse: true },
    payment: { type: Types.ObjectId, ref: "Payment" },
    paidAt: Date,
    failureReason: { type: String, maxlength: 300 },
    /** Set once licences exist for every item; fulfilment is idempotent and resumable until then. */
    fulfilledAt: Date,
    /** Receipt + licence email delivery state; prevents duplicate sends when webhooks are retried. */
    receiptEmail: { type: emailStatusSchema, default: () => ({}) },
    billingCountry: { type: String, uppercase: true, maxlength: 2 },
  },
  { timestamps: true },
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ "receiptEmail.status": 1, status: 1 });

export type OrderDoc = InferSchemaType<typeof orderSchema>;
export const Order = model("Order", orderSchema);
