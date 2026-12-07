import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import { corsOptions } from "./config/cors.js";
import { isProd } from "./config/env.js";
import { sanitize } from "./middleware/sanitize.js";
import { globalLimiter } from "./middleware/rateLimit.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { api } from "./routes/index.js";
import { asyncHandler } from "./utils/asyncHandler.js";
import { webhookHandler } from "./controllers/webhook.controller.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", isProd ? 1 : false); // behind one reverse proxy in production so rate limits see real client IPs

  app.use(helmet({ crossOriginResourcePolicy: { policy: "same-site" } }));
  app.use(cors(corsOptions));
  app.use(compression());
  // Stripe signs the exact bytes it sends, so this route gets the raw body and must be mounted BEFORE express.json().
  // It sits outside the global rate limiter (Stripe retries bursts) and outside CORS-dependent browser flows.
  app.post("/api/webhooks/stripe", express.raw({ type: "application/json", limit: "1mb" }), asyncHandler(webhookHandler("stripe")));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(sanitize);
  app.use("/api", globalLimiter, api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
