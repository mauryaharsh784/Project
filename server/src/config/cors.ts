import type { CorsOptions } from "cors";
import { env, isProd } from "./env.js";

const allowed = env.CORS_ORIGINS.split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);

/** In development the site may be opened as localhost, 127.0.0.1 or [::1], on any port (Vite moves to 5174 when 5173 is busy). */
const LOCAL_DEV_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

export function isOriginAllowed(origin: string | undefined): boolean {
  // Same-origin / server-to-server requests have no Origin header.
  if (!origin) return true;
  if (allowed.includes(origin.replace(/\/$/, ""))) return true;
  return !isProd && LOCAL_DEV_ORIGIN.test(origin);
}

export const corsOptions: CorsOptions = {
  origin(origin, cb) {
    if (isOriginAllowed(origin)) return cb(null, true);
    cb(new Error("Origin not allowed by CORS"));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "X-CSRF-Token"],
  maxAge: 600,
};
