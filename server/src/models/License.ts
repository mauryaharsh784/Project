import { Schema, model, Types, type InferSchemaType } from "mongoose";

export const LICENSE_STATUSES = ["inactive", "active", "expired", "revoked"] as const;

/**
 * Status meaning:
 *  inactive - issued (payment verified) but not yet activated, or deactivated by an admin
 *  active   - activated on at least one device and inside its validity window
 *  expired  - validity window ended (renewal returns it to active/inactive)
 *  revoked  - permanently blocked by an admin (refund, abuse)
 *
 * The raw key is NEVER stored: only keyHash (peppered SHA-256) and the last four characters for display.
 */
const licenseSchema = new Schema(
  {
    keyHash: { type: String, required: true, unique: true, select: false },
    keyLast4: { type: String, required: true, minlength: 4, maxlength: 4 },
    product: { type: Types.ObjectId, ref: "Product", required: true, index: true },
    order: { type: Types.ObjectId, ref: "Order", required: true, index: true },
    /** Index of the order line this licence was issued for; (order, orderItemIndex) is unique so a retried webhook cannot issue twice. */
    orderItemIndex: { type: Number, default: 0, min: 0 },
    payment: { type: Types.ObjectId, ref: "Payment", index: true },
    paymentTransactionId: { type: String, maxlength: 120 },
    /** Purchased term in calendar months (durationDays is the derived day count kept for compatibility). */
    durationMonths: { type: Number, min: 1, max: 120 },
    startsAt: Date,
    purchasedAt: Date,
    /** AES-GCM copy so the owner can view their key in the dashboard. Never returned by default; admin/owner reveal only. */
    keyEnc: { type: String, select: false },
    expiredNoticeSentAt: Date,
    /** Purchaser. Set at issue time. */
    user: { type: Types.ObjectId, ref: "User", required: true, index: true },
    /** Account the key was activated under (may equal user). */
    activatedBy: { type: Types.ObjectId, ref: "User" },
    status: { type: String, enum: LICENSE_STATUSES, default: "inactive", index: true },
    durationDays: { type: Number, required: true, min: 1 },
    activationLimit: { type: Number, required: true, min: 1, max: 100 },
    activationCount: { type: Number, default: 0, min: 0 },
    activatedAt: Date,
    expiresAt: { type: Date, required: true, index: true },
    renewalCount: { type: Number, default: 0, min: 0 },
    revokedAt: Date,
    revokedReason: { type: String, maxlength: 500 },
    reminderSentAt: Date,
    notes: { type: String, maxlength: 1000 },
  },
  { timestamps: true },
);

licenseSchema.index({ order: 1, orderItemIndex: 1 }, { unique: true });
licenseSchema.index({ user: 1, status: 1 });
licenseSchema.index({ status: 1, expiresAt: 1 });

licenseSchema.pre("validate", function () {
  if (this.activationCount > this.activationLimit) {
    this.invalidate("activationCount", "activationCount cannot exceed activationLimit");
  }
});

licenseSchema.methods.isUsable = function (now = new Date()): boolean {
  return this.status !== "revoked" && this.status !== "expired" && this.expiresAt > now;
};

export type LicenseDoc = InferSchemaType<typeof licenseSchema>;
export const License = model("License", licenseSchema);
