import { z } from "zod";

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
// Reject control characters and angle brackets in free-text names (XSS defence in depth; output is also escaped by React).
const safeName = text(2, 80).regex(/^[^<>\u0000-\u001f]+$/, "Name contains invalid characters");

export const contactSchema = z.object({
  name: safeName,
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  company: text(0, 120).optional().or(z.literal("")),
  category: z.enum(["general", "sales", "demo", "technical", "billing", "license"]).default("general"),
  subject: text(3, 140),
  message: text(10, 5000),
  /** Honeypot: real users never fill this field. */
  website: z.string().max(200).optional(),
});

export const newsletterSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  website: z.string().max(200).optional(),
});

export const productListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  os: z.enum(["windows", "macos", "linux", "android", "ios", "web"]).optional(),
  delivery: z.enum(["saas", "download"]).optional(),
});
