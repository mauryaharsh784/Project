import { Schema, model, Types, type InferSchemaType } from "mongoose";

const replySchema = new Schema(
  {
    author: { type: Types.ObjectId, ref: "User" },
    authorRole: { type: String, enum: ["customer", "admin"], required: true },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const ticketSchema = new Schema(
  {
    ticketNumber: { type: String, required: true, unique: true },
    /** Present for signed-in customers; guest contact-form and demo requests have only name/email. */
    user: { type: Types.ObjectId, ref: "User", index: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
    category: { type: String, enum: ["general", "sales", "demo", "technical", "billing", "license"], default: "general", index: true },
    subject: { type: String, required: true, trim: true, minlength: 3, maxlength: 140 },
    message: { type: String, required: true, trim: true, minlength: 10, maxlength: 5000 },
    status: { type: String, enum: ["open", "in_progress", "resolved", "closed"], default: "open", index: true },
    priority: { type: String, enum: ["low", "normal", "high"], default: "normal" },
    company: { type: String, trim: true, maxlength: 120 },
    replies: { type: [replySchema], default: [] },
    ip: { type: String, maxlength: 64 },
  },
  { timestamps: true },
);

ticketSchema.index({ status: 1, createdAt: -1 });

export type SupportTicketDoc = InferSchemaType<typeof ticketSchema>;
export const SupportTicket = model("SupportTicket", ticketSchema);
