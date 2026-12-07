// import "dotenv/config";
// import { z } from "zod";

// const optionalStr = z.string().optional().default("");

// const schema = z.object({
//   NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
//   PORT: z.coerce.number().int().positive().default(5000),
//   CLIENT_URL: z.string().url().default("http://localhost:5173"),
//   CORS_ORIGINS: z.string().default("http://localhost:5173"),
//   MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/cyantra"),

//   JWT_ACCESS_SECRET: z.string().min(32).default("dev-only-access-secret-change-me-0000000000"),
//   JWT_REFRESH_SECRET: z.string().min(32).default("dev-only-refresh-secret-change-me-000000000"),
//   COOKIE_DOMAIN: optionalStr,
//   ADMIN_EMAIL: optionalStr,
//   ADMIN_PASSWORD: optionalStr,
//   ADMIN_NAME: z.string().default("Cyantra Admin"),
//   /** Secret code required to create an ADMIN account from the Create account page. Unset = admin sign-up is disabled. */
//   ADMIN_SIGNUP_CODE: z.string().trim().min(12, "ADMIN_SIGNUP_CODE must be at least 12 characters").optional().or(z.literal("").transform(() => undefined)),

//   STRIPE_SECRET_KEY: optionalStr,
//   STRIPE_WEBHOOK_SECRET: optionalStr,
//   PAYPAL_CLIENT_ID: optionalStr,
//   PAYPAL_CLIENT_SECRET: optionalStr,
//   PAYPAL_WEBHOOK_ID: optionalStr,
//   PAYPAL_ENV: z.enum(["sandbox", "live"]).default("sandbox"),

//   RESEND_API_KEY: optionalStr,
//   EMAIL_FROM: z.string().default("Cyantra <no-reply@localhost>"),
//   SUPPORT_EMAIL: z.string().default("support@localhost"),
//   LICENSE_HASH_PEPPER: z.string().min(32).default("dev-only-license-pepper-change-me-00000000"),
//   /** AES-256-GCM key material (any string >= 32 chars; hashed to 32 bytes) used to keep an owner-viewable encrypted copy of each key. */
//   LICENSE_ENCRYPTION_KEY: z.string().min(32).default("dev-only-license-enc-key-change-me-0000000"),

//   /** stripe = real Stripe Checkout. test = built-in demo payment page, NO money moves (refused in production). */
//   PAYMENT_MODE: z.enum(["stripe", "test"]).default("stripe"),
//   /** s3 = private S3-compatible bucket. local = files on this server's disk (development / small installs). */
//   STORAGE_DRIVER: z.enum(["s3", "local"]).default("s3"),
//   LOCAL_STORAGE_DIR: z.string().default("./storage"),

//   // Private S3-compatible storage (AWS S3, Cloudflare R2, MinIO, Backblaze B2 ...). Leave blank to disable file hosting.
//   S3_BUCKET: optionalStr,
//   S3_REGION: z.string().default("auto"),
//   S3_ENDPOINT: optionalStr,
//   S3_ACCESS_KEY_ID: optionalStr,
//   S3_SECRET_ACCESS_KEY: optionalStr,
//   S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("false"),
//   MAX_UPLOAD_MB: z.coerce.number().int().positive().default(2048),
//   /** proxy = stream the file through the API (storage URL never leaves the server). redirect = 302 to a 60 s presigned URL. */
//   DOWNLOAD_MODE: z.enum(["proxy", "redirect"]).default("proxy"),
//   DOWNLOAD_TOKEN_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),

//   REQUIRE_VERIFIED_EMAIL_FOR_CHECKOUT: z.enum(["true", "false"]).default("false"),
//   JOBS_ENABLED: z.enum(["true", "false"]).default("true"),
//   EXPIRY_REMINDER_DAYS: z.coerce.number().int().min(1).max(60).default(7),
// });

// export type Env = z.infer<typeof schema>;

// export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
//   const parsed = schema.safeParse(source);
//   if (!parsed.success) {
//     const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
//     throw new Error(`Invalid environment configuration:\n${issues}`);
//   }
//   const e = parsed.data;
//   if (e.NODE_ENV === "production") {
//     const insecure = [e.JWT_ACCESS_SECRET, e.JWT_REFRESH_SECRET, e.LICENSE_HASH_PEPPER].some((s) =>
//       s.startsWith("dev-only"),
//     ) || e.LICENSE_ENCRYPTION_KEY.startsWith("dev-only");
//     if (insecure) throw new Error("Refusing to start in production with default dev-only secrets.");
//     if (e.PAYMENT_MODE === "test") throw new Error("Refusing to start in production with PAYMENT_MODE=test (it would hand out licences without payment).");
//     if (e.ADMIN_SIGNUP_CODE?.startsWith("dev-")) throw new Error("Refusing to start in production with the example ADMIN_SIGNUP_CODE. Choose your own secret code or leave it empty.");
//   }
//   return e;
// }

// export const env = parseEnv();
// export const isProd = env.NODE_ENV === "production";

// export const storageConfigured = () => env.STORAGE_DRIVER === "local" || Boolean(env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY);



import "dotenv/config";
import { z } from "zod";

const optionalStr = z.string().optional().default("");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/cyantra"),

  JWT_ACCESS_SECRET: z.string().min(32).default("dev-only-access-secret-change-me-0000000000"),
  JWT_REFRESH_SECRET: z.string().min(32).default("dev-only-refresh-secret-change-me-000000000"),
  COOKIE_DOMAIN: optionalStr,

  ADMIN_EMAIL: optionalStr,
  ADMIN_PASSWORD: optionalStr,
  ADMIN_NAME: z.string().default("Cyantra Admin"),

  /** Secret code required to create an ADMIN account from the Create account page. Unset = admin sign-up is disabled. */
  ADMIN_SIGNUP_CODE: z.string()
    .trim()
    .min(12, "ADMIN_SIGNUP_CODE must be at least 12 characters")
    .optional()
    .or(z.literal("").transform(() => undefined)),

  STRIPE_SECRET_KEY: optionalStr,
  STRIPE_WEBHOOK_SECRET: optionalStr,
  PAYPAL_CLIENT_ID: optionalStr,
  PAYPAL_CLIENT_SECRET: optionalStr,
  PAYPAL_WEBHOOK_ID: optionalStr,
  PAYPAL_ENV: z.enum(["sandbox", "live"]).default("sandbox"),

  // Gmail SMTP email configuration
  SMTP_HOST: z.string().default("smtp.gmail.com"),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.enum(["true", "false"]).default("false"),
  SMTP_USER: optionalStr,
  SMTP_PASS: optionalStr,

  EMAIL_FROM: optionalStr,
  SUPPORT_EMAIL: z.string().default("support@localhost"),

  LICENSE_HASH_PEPPER: z.string().min(32).default("dev-only-license-pepper-change-me-00000000"),

  /** AES-256-GCM key material used to keep an owner-viewable encrypted copy of each key. */
  LICENSE_ENCRYPTION_KEY: z.string().min(32).default("dev-only-license-enc-key-change-me-0000000"),

  /** stripe = real Stripe Checkout. test = built-in demo payment page, NO money moves (refused in production). */
  PAYMENT_MODE: z.enum(["stripe", "test"]).default("stripe"),

  /** s3 = private S3-compatible bucket. local = files on this server's disk. */
  STORAGE_DRIVER: z.enum(["s3", "local"]).default("s3"),
  LOCAL_STORAGE_DIR: z.string().default("./storage"),

  // Private S3-compatible storage
  S3_BUCKET: optionalStr,
  S3_REGION: z.string().default("auto"),
  S3_ENDPOINT: optionalStr,
  S3_ACCESS_KEY_ID: optionalStr,
  S3_SECRET_ACCESS_KEY: optionalStr,
  S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("false"),

  MAX_UPLOAD_MB: z.coerce.number().int().positive().default(2048),

  /** proxy = stream file through API; redirect = 302 to a presigned URL. */
  DOWNLOAD_MODE: z.enum(["proxy", "redirect"]).default("proxy"),
  DOWNLOAD_TOKEN_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),

  REQUIRE_VERIFIED_EMAIL_FOR_CHECKOUT: z.enum(["true", "false"]).default("false"),
  JOBS_ENABLED: z.enum(["true", "false"]).default("true"),
  EXPIRY_REMINDER_DAYS: z.coerce.number().int().min(1).max(60).default(7),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");

    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  const e = parsed.data;

  if (e.NODE_ENV === "production") {
    const insecure = [
      e.JWT_ACCESS_SECRET,
      e.JWT_REFRESH_SECRET,
      e.LICENSE_HASH_PEPPER,
    ].some((s) => s.startsWith("dev-only")) ||
      e.LICENSE_ENCRYPTION_KEY.startsWith("dev-only");

    if (insecure) {
      throw new Error(
        "Refusing to start in production with default dev-only secrets.",
      );
    }

    if (e.PAYMENT_MODE === "test") {
      throw new Error(
        "Refusing to start in production with PAYMENT_MODE=test (it would hand out licences without payment).",
      );
    }

    if (e.ADMIN_SIGNUP_CODE?.startsWith("dev-")) {
      throw new Error(
        "Refusing to start in production with the example ADMIN_SIGNUP_CODE. Choose your own secret code or leave it empty.",
      );
    }
  }

  return e;
}

export const env = parseEnv();
export const isProd = env.NODE_ENV === "production";

export const storageConfigured = () =>
  env.STORAGE_DRIVER === "local" ||
  Boolean(
    env.S3_BUCKET &&
    env.S3_ACCESS_KEY_ID &&
    env.S3_SECRET_ACCESS_KEY,
  );
