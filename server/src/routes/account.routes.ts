import { Router } from "express";
import rateLimit from "express-rate-limit";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validate } from "../middleware/validate.js";
import { authLimiter } from "../middleware/rateLimit.js";
import { noStore, requireAuth } from "../middleware/auth.js";
import { activateSchema, checkoutSchema, testPaySchema } from "../validators/commerce.js";
import * as c from "../controllers/account.controller.js";

const checkoutLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false, message: { error: { message: "Too many checkout attempts. Please try again later." } } });
const keyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false, message: { error: { message: "Too many requests. Please wait a few minutes." } } });

export const accountRoutes = Router();

// Product software calls these with the licence key (no browser session). Strictly rate-limited against key guessing.
accountRoutes.post("/licenses/activate", authLimiter, validate(activateSchema), asyncHandler(c.activateDevice));
accountRoutes.post("/licenses/validate", authLimiter, validate(activateSchema), asyncHandler(c.validateDevice));

// Auth is applied per route (not router.use) so unknown /api paths still fall through to the JSON 404 handler.
const authed = [noStore, requireAuth];
accountRoutes.post("/checkout", ...authed, checkoutLimiter, validate(checkoutSchema), asyncHandler(c.checkout));
accountRoutes.post("/checkout/test-pay", ...authed, checkoutLimiter, validate(testPaySchema), asyncHandler(c.testPay));
accountRoutes.get("/orders", ...authed, asyncHandler(c.listOrders));
accountRoutes.get("/orders/:orderNumber", ...authed, asyncHandler(c.getOrder));
accountRoutes.get("/licenses", ...authed, asyncHandler(c.listLicenses));
accountRoutes.post("/licenses/:id/reveal", ...authed, keyLimiter, asyncHandler(c.revealKey));
accountRoutes.post("/licenses/:id/access", ...authed, keyLimiter, asyncHandler(c.access));
accountRoutes.post("/licenses/:id/download", ...authed, keyLimiter, asyncHandler(c.downloadLink));
accountRoutes.get("/downloads", ...authed, asyncHandler(c.myDownloads));
accountRoutes.get("/downloads/:token", ...authed, asyncHandler(c.streamDownload));
