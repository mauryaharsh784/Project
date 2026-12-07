import { Schema, model, Types, type InferSchemaType } from "mongoose";

const auditLogSchema = new Schema(
  {
    actor: { type: Types.ObjectId, ref: "User", required: true, index: true },
    actorEmail: { type: String, required: true },
    action: { type: String, required: true, maxlength: 80, index: true }, // e.g. "license.revoke"
    entityType: { type: String, required: true, maxlength: 40 },
    entityId: { type: String, required: true, maxlength: 64 },
    before: Schema.Types.Mixed,
    after: Schema.Types.Mixed,
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 300 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });

// Append-only: block updates and deletes at the application layer.
for (const op of ["updateOne", "updateMany", "findOneAndUpdate", "findOneAndDelete", "deleteOne", "deleteMany", "replaceOne"] as const) {
  auditLogSchema.pre(op as "updateOne", function () {
    throw new Error("AuditLog is append-only");
  });
}

export type AuditLogDoc = InferSchemaType<typeof auditLogSchema>;
export const AuditLog = model("AuditLog", auditLogSchema);
