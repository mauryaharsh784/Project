import { Schema, model, Types, type InferSchemaType } from "mongoose";

const activationSchema = new Schema(
  {
    license: { type: Types.ObjectId, ref: "License", required: true, index: true },
    user: { type: Types.ObjectId, ref: "User", required: true, index: true },
    product: { type: Types.ObjectId, ref: "Product", required: true },
    /** SHA-256 of the client-supplied device identifier. Raw identifiers are never stored. */
    deviceHash: { type: String, required: true },
    deviceName: { type: String, trim: true, maxlength: 80, default: "Unnamed device" },
    platform: { type: String, trim: true, maxlength: 40 },
    ip: { type: String, maxlength: 64 },
    status: { type: String, enum: ["active", "deactivated"], default: "active", index: true },
    activatedAt: { type: Date, default: Date.now },
    deactivatedAt: Date,
    deactivatedBy: { type: Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

// Duplicate-activation prevention: one record per license + device.
activationSchema.index({ license: 1, deviceHash: 1 }, { unique: true });

export type ActivationDoc = InferSchemaType<typeof activationSchema>;
export const Activation = model("Activation", activationSchema);
