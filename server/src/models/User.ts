import { Schema, model, type InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email address"],
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["customer", "admin"], default: "customer", index: true },
    status: { type: String, enum: ["active", "suspended"], default: "active", index: true },
    emailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    /** Bump to invalidate every refresh token for this user (logout everywhere, password change). */
    tokenVersion: { type: Number, default: 0, select: false },
    country: { type: String, trim: true, maxlength: 2, uppercase: true },
    company: { type: String, trim: true, maxlength: 120 },
    lastLoginAt: Date,
  },
  { timestamps: true },
);

userSchema.index({ name: "text", email: "text" });
userSchema.set("toJSON", {
  transform: (_d, ret: Record<string, unknown>) => {
    for (const k of ["passwordHash", "emailVerificationTokenHash", "emailVerificationExpires", "passwordResetTokenHash", "passwordResetExpires", "tokenVersion", "__v"]) delete ret[k];
    return ret;
  },
});

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = model("User", userSchema);
