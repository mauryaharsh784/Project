import { z } from "zod";

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
export const password = z.string().min(10, "Use at least 10 characters.").max(128)
  .refine((v) => /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v), "Include upper-case, lower-case and a number.");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80).regex(/^[^<>]*$/, "Name can't contain markup."), email, password,
  accountType: z.enum(["user", "admin"]).default("user"),
  adminCode: z.string().max(200).optional(),
});
export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password });
export const verifySchema = z.object({ token: z.string().min(20).max(200) });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password });
