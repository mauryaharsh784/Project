import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { Readable, Transform } from "node:stream";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env, storageConfigured } from "../config/env.js";
import { pipeline } from "node:stream/promises";
import { ApiError } from "../utils/ApiError.js";

let client: S3Client | null = null;
function s3(): S3Client {
  if (!storageConfigured()) throw new ApiError(503, "File storage isn't configured on this server yet.");
  return (client ??= new S3Client({
    region: env.S3_REGION,
    ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
    forcePathStyle: env.S3_FORCE_PATH_STYLE === "true",
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
  }));
}

/* ---------------- local-disk driver (STORAGE_DRIVER=local) ---------------- */
export const isLocalStorage = () => env.STORAGE_DRIVER === "local";
const localRoot = () => resolve(env.LOCAL_STORAGE_DIR);
/** Maps a storage key to a file path and refuses anything that would escape the storage folder. */
function localPath(key: string): string {
  const root = localRoot();
  const full = resolve(root, key);
  if (!full.startsWith(root + sep)) throw ApiError.badRequest("Invalid storage key.");
  return full;
}
const uploadSig = (key: string, exp: number) => createHmac("sha256", env.JWT_ACCESS_SECRET).update(`upload:${key}:${exp}`).digest("hex");
/** Signed, 15-minute upload URL served by this API (replaces the S3 presigned PUT when using local storage). */
export function localUploadUrl(key: string): string {
  const exp = Date.now() + 15 * 60_000;
  return `/api/admin/uploads/local?key=${encodeURIComponent(key)}&exp=${exp}&sig=${uploadSig(key, exp)}`;
}
export function verifyLocalUpload(key: string, exp: number, sig: string): boolean {
  if (!key || !Number.isFinite(exp) || exp < Date.now()) return false;
  const a = Buffer.from(uploadSig(key, exp)), b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function saveLocalUpload(key: string, source: NodeJS.ReadableStream, maxBytes: number): Promise<number> {
  const file = localPath(key);
  await mkdir(dirname(file), { recursive: true });
  let size = 0;
  const limiter = new Transform({ transform(chunk, _e, cb) { size += chunk.length; cb(size > maxBytes ? new ApiError(413, "File is too large.") : null, chunk); } });
  try { await pipeline(source as Readable, limiter, createWriteStream(file)); }
  catch (e) { await rm(file, { force: true }); throw e; }
  return size;
}

export const ALLOWED_EXTENSIONS = [".zip", ".exe", ".msi", ".dmg", ".pkg", ".deb", ".rpm", ".apk", ".appimage", ".tar.gz", ".tgz", ".7z"];
export const maxUploadBytes = () => env.MAX_UPLOAD_MB * 1024 * 1024;

export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  return base.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "").slice(0, 120) || "file";
}
export const hasAllowedExtension = (name: string) => ALLOWED_EXTENSIONS.some((e) => name.toLowerCase().endsWith(e));

/** Keys are namespaced per product/version and include random bytes, so they can't be guessed or overwritten. */
export const buildKey = (slug: string, version: string, fileName: string) =>
  `products/${slug}/${version.replace(/[^A-Za-z0-9._-]/g, "_")}/${randomBytes(8).toString("hex")}-${safeFileName(fileName)}`;

/** Short-lived presigned PUT so an admin's browser uploads straight to the private bucket (no large files through the API). */
export async function presignUpload(key: string, contentType: string): Promise<string> {
  if (isLocalStorage()) return localUploadUrl(key);
  return getSignedUrl(s3(), new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, ContentType: contentType }), { expiresIn: 15 * 60 });
}

export async function headObject(key: string): Promise<{ size: number; contentType?: string } | null> {
  if (isLocalStorage()) {
    try { const st = await stat(localPath(key)); return st.isFile() ? { size: st.size } : null; } catch { return null; }
  }
  try {
    const r = await s3().send(new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    return { size: r.ContentLength ?? 0, contentType: r.ContentType };
  } catch (e) {
    const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404 || (e as { name?: string }).name === "NotFound") return null;
    throw e;
  }
}

export async function getObjectStream(key: string): Promise<{ body: Readable; size?: number; contentType?: string }> {
  if (isLocalStorage()) {
    const file = localPath(key);
    const st = await stat(file).catch(() => null);
    if (!st?.isFile()) throw new ApiError(404, "The file is missing from storage. Please contact support.");
    return { body: createReadStream(file), size: st.size };
  }
  const r = await s3().send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  return { body: r.Body as Readable, size: r.ContentLength, contentType: r.ContentType };
}

/** Only used when DOWNLOAD_MODE=redirect: a 60-second signed GET forced to download as an attachment. */
export async function presignDownload(key: string, fileName: string): Promise<string> {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key, ResponseContentDisposition: `attachment; filename="${safeFileName(fileName)}"` }), { expiresIn: 60 });
}

export async function deleteObject(key: string) {
  if (isLocalStorage()) { await rm(localPath(key), { force: true }); return; }
  await s3().send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
}

/** Server-side upload (used by the demo-file seeder). Admin uploads from the browser use presignUpload instead. */
export async function putObject(key: string, body: Buffer, contentType: string) {
  if (isLocalStorage()) { const file = localPath(key); await mkdir(dirname(file), { recursive: true }); await writeFile(file, body); return; }
  await s3().send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: body, ContentType: contentType }));
}
