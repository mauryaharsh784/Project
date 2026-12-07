import { Router } from "express";
import mongoose from "mongoose";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validate } from "../middleware/validate.js";
import { formLimiter } from "../middleware/rateLimit.js";
import { contactSchema, newsletterSchema, productListQuery } from "../validators/public.js";
import { authRoutes } from "./auth.routes.js";
import { accountRoutes } from "./account.routes.js";
import { adminRoutes } from "./admin.routes.js";
import { getProduct, listProducts, submitContact, subscribeNewsletter } from "../controllers/public.controller.js";

export const api = Router();

api.get("/health", (_req, res) => {
  const states = ["disconnected", "connected", "connecting", "disconnecting"];
  res.json({ ok: true, service: "cyantra-api", db: states[mongoose.connection.readyState] ?? "unknown", time: new Date().toISOString() });
});

api.get("/products", validate(productListQuery, "query"), asyncHandler(listProducts));
api.get("/products/:slug", asyncHandler(getProduct));
api.post("/contact", formLimiter, validate(contactSchema), asyncHandler(submitContact));
api.post("/newsletter", formLimiter, validate(newsletterSchema), asyncHandler(subscribeNewsletter));

api.use("/auth", authRoutes);
api.use("/admin", adminRoutes);
api.use("/", accountRoutes);
