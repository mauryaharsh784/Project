import { Download, License, Product } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { randomToken, sha256 } from "../utils/crypto.js";
import { env } from "../config/env.js";
import { isUsable } from "./license.service.js";

interface VersionRow { version: string; storageKey?: string | null; fileName?: string | null; sizeBytes?: number | null; available?: boolean | null }
interface FileProduct { version: string; versions?: VersionRow[]; downloadFile?: { path?: string | null; fileName?: string | null; sizeBytes?: number | null } | null }

/** The file customers get: the product's current version entry, falling back to the legacy single downloadFile. */
export function currentFile(p: FileProduct): { version: string; key: string; fileName: string; sizeBytes?: number } | null {
  const v = p.versions?.find((x) => x.version === p.version);
  if (v?.storageKey && v.available !== false) return { version: v.version, key: v.storageKey, fileName: v.fileName ?? `${p.version}.zip`, sizeBytes: v.sizeBytes ?? undefined };
  if (!v && p.downloadFile?.path) return { version: p.version, key: p.downloadFile.path, fileName: p.downloadFile.fileName ?? `${p.version}.zip`, sizeBytes: p.downloadFile.sizeBytes ?? undefined };
  return null;
}

/** Re-checked on issue AND on use: ownership, revocation, expiry, product switch and file availability. */
export async function assertCanAccess(userId: string, licenseId: string) {
  const license = await License.findOne({ _id: licenseId, user: userId });
  if (!license) throw ApiError.notFound("Licence not found");
  if (!isUsable(license)) throw ApiError.forbidden(license.status === "revoked" ? "This licence has been revoked." : "This licence has expired. Renew to regain access.");
  const product = await Product.findById(license.product);
  if (!product || product.status === "archived") throw ApiError.notFound("Product not found");
  return { license, product };
}

export async function issueDownloadLink(userId: string, licenseId: string, meta: { ip?: string; userAgent?: string }) {
  const { license, product } = await assertCanAccess(userId, licenseId);
  if (product.deliveryType !== "download") throw ApiError.badRequest("This product is a hosted application, not a download.");
  if (!product.downloadEnabled) throw ApiError.forbidden("Downloads for this product are temporarily unavailable.");
  const file = currentFile(product);
  if (!file) throw new ApiError(404, "The installer isn't available yet. Please contact support.");

  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + env.DOWNLOAD_TOKEN_TTL_SECONDS * 1000);
  await Download.create({ user: userId, product: product._id, license: license._id, version: file.version, fileName: file.fileName, sizeBytes: file.sizeBytes, tokenHash: sha256(token), expiresAt, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 300), outcome: "issued" });
  return { url: `/api/downloads/${token}`, fileName: file.fileName, version: file.version, sizeBytes: file.sizeBytes, expiresAt };
}

/** Single-use redemption. Returns what to stream; marks the record completed atomically so a link can't be replayed. */
export async function redeemDownload(userId: string, token: string) {
  const rec = await Download.findOne({ tokenHash: sha256(token) }).select("+tokenHash");
  if (!rec || String(rec.user) !== userId) throw ApiError.notFound("This download link isn't valid.");
  if (rec.expiresAt.getTime() < Date.now() || rec.downloadedAt) throw new ApiError(410, "This download link has expired. Request a new one from your dashboard.");

  let access;
  try { access = await assertCanAccess(userId, String(rec.license)); }
  catch (e) { await Download.updateOne({ _id: rec._id }, { outcome: "blocked" }); throw e; }
  const { product } = access;
  if (!product.downloadEnabled) { await Download.updateOne({ _id: rec._id }, { outcome: "blocked" }); throw ApiError.forbidden("Downloads for this product are temporarily unavailable."); }

  const version = product.versions.find((v) => v.version === rec.version);
  const file = version?.storageKey && version.available !== false ? { key: version.storageKey, fileName: version.fileName ?? rec.fileName ?? "download" }
    : product.downloadFile?.path && rec.version === product.version ? { key: product.downloadFile.path, fileName: product.downloadFile.fileName ?? "download" } : null;
  if (!file) { await Download.updateOne({ _id: rec._id }, { outcome: "blocked" }); throw new ApiError(404, "That version is no longer available."); }

  const claimed = await Download.findOneAndUpdate({ _id: rec._id, downloadedAt: null }, { downloadedAt: new Date(), outcome: "completed" });
  if (!claimed) throw new ApiError(410, "This download link has already been used.");
  return file;
}

export async function unlockAccess(userId: string, licenseId: string, meta: { ip?: string; userAgent?: string }) {
  const { product } = await assertCanAccess(userId, licenseId);
  if (product.deliveryType === "saas") {
    if (!product.accessUrl) throw new ApiError(404, "The application link isn't configured yet. Please contact support.");
    return { type: "saas" as const, url: product.accessUrl };
  }
  return { type: "download" as const, ...(await issueDownloadLink(userId, licenseId, meta)) };
}
