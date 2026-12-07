import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validate } from "../middleware/validate.js";
import { noStore, requireAdmin, requireAuth } from "../middleware/auth.js";
import { createProductSchema, extendSchema, pageQuery, pricingSchema, productPatchSchema, registerVersionSchema, revokeSchema, uploadUrlSchema, versionPatchSchema } from "../validators/commerce.js";
import * as a from "../controllers/admin.controller.js";

export const adminRoutes = Router();
adminRoutes.use(noStore, requireAuth, requireAdmin);

adminRoutes.get("/stats", asyncHandler(a.stats));
adminRoutes.get("/orders", validate(pageQuery, "query"), asyncHandler(a.listOrders));
adminRoutes.post("/orders/:id/resend-receipt", asyncHandler(a.resendReceipt));
adminRoutes.get("/licenses", validate(pageQuery, "query"), asyncHandler(a.listLicenses));
adminRoutes.get("/licenses/:id", asyncHandler(a.getLicense));
adminRoutes.post("/licenses/:id/extend", validate(extendSchema), asyncHandler(a.extendLicense));
adminRoutes.post("/licenses/:id/revoke", validate(revokeSchema), asyncHandler(a.revokeLicense));
adminRoutes.post("/licenses/:id/reinstate", asyncHandler(a.reinstateLicense));
adminRoutes.get("/downloads", validate(pageQuery, "query"), asyncHandler(a.listDownloads));
adminRoutes.get("/products", asyncHandler(a.listProducts));
adminRoutes.post("/products", validate(createProductSchema), asyncHandler(a.createProduct));
adminRoutes.delete("/products/:id", asyncHandler(a.deleteProduct));
adminRoutes.put("/products/:id/pricing", validate(pricingSchema), asyncHandler(a.updatePricing));
adminRoutes.patch("/products/:id", validate(productPatchSchema), asyncHandler(a.patchProduct));
adminRoutes.put("/uploads/local", asyncHandler(a.localUpload));
adminRoutes.post("/products/:id/upload-url", validate(uploadUrlSchema), asyncHandler(a.uploadUrl));
adminRoutes.post("/products/:id/versions", validate(registerVersionSchema), asyncHandler(a.registerVersion));
adminRoutes.patch("/products/:id/versions/:version", validate(versionPatchSchema), asyncHandler(a.patchVersion));
adminRoutes.get("/audit", asyncHandler(a.auditLog));
