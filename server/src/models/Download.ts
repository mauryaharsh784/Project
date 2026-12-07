import { Schema, model, Types, type InferSchemaType } from "mongoose";

const downloadSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: "User", required: true, index: true },
    product: { type: Types.ObjectId, ref: "Product", required: true, index: true },
    license: { type: Types.ObjectId, ref: "License", required: true },
    version: { type: String, required: true },
    fileName: { type: String, maxlength: 200 },
    sizeBytes: { type: Number, min: 0 },
    /** issued = link created, completed = streaming started/finished, blocked = refused (e.g. licence expired between issue and use). */
    outcome: { type: String, enum: ["issued", "completed", "blocked"], default: "issued", index: true },
    /** Short-lived signed download token; only its hash is stored. */
    tokenHash: { type: String, required: true, unique: true, select: false },
    expiresAt: { type: Date, required: true },
    downloadedAt: Date,
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 300 },
  },
  { timestamps: true },
);

// Download history is kept for two years after the link's expiry, then purged by MongoDB's TTL monitor.
downloadSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 730 });
downloadSchema.index({ license: 1, createdAt: -1 });

export type DownloadDoc = InferSchemaType<typeof downloadSchema>;
export const Download = model("Download", downloadSchema);
