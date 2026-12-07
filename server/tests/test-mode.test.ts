import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { createApp } from "../src/app.js";
import { env, parseEnv } from "../src/config/env.js";
import { isOriginAllowed } from "../src/config/cors.js";
import { completeTestPayment } from "../src/services/checkout.service.js";
import { testProvider } from "../src/services/payments/test.provider.js";
import { ProviderNotConfiguredError, WebhookSignatureError } from "../src/services/payments/types.js";
import { deleteObject, getObjectStream, headObject, localUploadUrl, putObject, saveLocalUpload, verifyLocalUpload } from "../src/services/storage.service.js";

const app = createApp();
afterEach(() => vi.restoreAllMocks());

describe("CORS in development", () => {
  it("allows localhost, 127.0.0.1 and [::1] on any port, so login works however the site is opened", () => {
    for (const o of ["http://localhost:5173", "http://127.0.0.1:5173", "http://127.0.0.1:5174", "http://[::1]:3000"]) expect(isOriginAllowed(o), o).toBe(true);
  });
  it("still rejects other sites", async () => {
    expect(isOriginAllowed("https://evil.example")).toBe(false);
    expect(isOriginAllowed("http://localhost.evil.example")).toBe(false);
    const r = await request(app).post("/api/auth/login").set("Origin", "https://evil.example").send({ email: "a@b.co", password: "x" });
    expect(r.status).toBe(403);
  });
  it("accepts a login request from 127.0.0.1 past the CORS check", async () => {
    const r = await request(app).post("/api/auth/login").set("Origin", "http://127.0.0.1:5173").send({ email: "not-an-email", password: "x" });
    expect(r.status).toBe(400); // reaches validation instead of being blocked with 403
  });
});

describe("production safety", () => {
  const s = "x".repeat(48);
  const prod = { NODE_ENV: "production", JWT_ACCESS_SECRET: s, JWT_REFRESH_SECRET: s + "y", LICENSE_HASH_PEPPER: s + "z", LICENSE_ENCRYPTION_KEY: s + "k" };
  it("refuses PAYMENT_MODE=test in production", () => {
    expect(() => parseEnv({ ...prod, PAYMENT_MODE: "test" } as unknown as NodeJS.ProcessEnv)).toThrow(/PAYMENT_MODE=test/);
  });
  it("refuses the example admin sign-up code in production", () => {
    expect(() => parseEnv({ ...prod, ADMIN_SIGNUP_CODE: "dev-admin-code-change-me" } as unknown as NodeJS.ProcessEnv)).toThrow(/ADMIN_SIGNUP_CODE/);
  });
  it("allows test mode and local storage in development", () => {
    const e = parseEnv({ NODE_ENV: "development", PAYMENT_MODE: "test", STORAGE_DRIVER: "local" } as unknown as NodeJS.ProcessEnv);
    expect(e.PAYMENT_MODE).toBe("test");
    expect(e.STORAGE_DRIVER).toBe("local");
  });
});

describe("test payment provider", () => {
  it("is switched off unless PAYMENT_MODE=test and never accepts webhooks", async () => {
    await expect(testProvider.createCheckout({} as never)).rejects.toBeInstanceOf(ProviderNotConfiguredError);
    expect(() => testProvider.parseWebhook(Buffer.from("{}"), "sig")).toThrow(WebhookSignatureError);
  });
  it("returns a relative checkout page when enabled", async () => {
    const saved = env.PAYMENT_MODE; (env as { PAYMENT_MODE: string }).PAYMENT_MODE = "test";
    try {
      const s = await testProvider.createCheckout({ orderNumber: "CYN-1-ABC" } as never);
      expect(s.url).toBe("/checkout/test?order=CYN-1-ABC");
    } finally { (env as { PAYMENT_MODE: string }).PAYMENT_MODE = saved; }
  });
  it("cannot be used to pay in stripe mode", async () => {
    await expect(completeTestPayment("u1", "CYN-20260101-AAAAAA")).rejects.toMatchObject({ status: 404 });
  });
  it("the pay endpoint needs a login", async () => {
    const r = await request(app).post("/api/checkout/test-pay").send({ orderNumber: "CYN-20260101-AAAAAA" });
    expect(r.status).toBe(401);
  });
});

describe("local file storage", () => {
  const set = (k: string, v: string) => { (env as Record<string, unknown>)[k] = v; };
  it("stores, reads, and deletes files, and refuses paths outside its folder", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cyantra-storage-"));
    const saved = { d: env.STORAGE_DRIVER, p: env.LOCAL_STORAGE_DIR };
    set("STORAGE_DRIVER", "local"); set("LOCAL_STORAGE_DIR", dir);
    try {
      await putObject("products/demo/1.0.0/abc-file.zip", Buffer.from("hello"), "application/zip");
      expect(await headObject("products/demo/1.0.0/abc-file.zip")).toMatchObject({ size: 5 });
      const obj = await getObjectStream("products/demo/1.0.0/abc-file.zip");
      const chunks: Buffer[] = []; for await (const c of obj.body) chunks.push(c as Buffer);
      expect(Buffer.concat(chunks).toString()).toBe("hello");
      expect(await headObject("products/demo/missing.zip")).toBeNull();
      await expect(putObject("../escape.txt", Buffer.from("x"), "text/plain")).rejects.toMatchObject({ status: 400 });
      await deleteObject("products/demo/1.0.0/abc-file.zip");
      expect(await headObject("products/demo/1.0.0/abc-file.zip")).toBeNull();
      expect(await saveLocalUpload("products/demo/2.0.0/up.zip", Readable.from([Buffer.from("12345")]), 100)).toBe(5);
      await expect(saveLocalUpload("products/demo/2.0.0/big.zip", Readable.from([Buffer.alloc(50)]), 10)).rejects.toMatchObject({ status: 413 });
      expect(await headObject("products/demo/2.0.0/big.zip")).toBeNull(); // partial file removed
    } finally { set("STORAGE_DRIVER", saved.d); set("LOCAL_STORAGE_DIR", saved.p); await rm(dir, { recursive: true, force: true }); }
  });
  it("signs upload links so they cannot be forged or reused for another file", () => {
    const u = new URL("http://x" + localUploadUrl("products/a/1/f.zip"));
    const key = u.searchParams.get("key")!, exp = Number(u.searchParams.get("exp")), sig = u.searchParams.get("sig")!;
    expect(verifyLocalUpload(key, exp, sig)).toBe(true);
    expect(verifyLocalUpload("products/b/1/f.zip", exp, sig)).toBe(false);
    expect(verifyLocalUpload(key, exp - 1, sig)).toBe(false);
    expect(verifyLocalUpload(key, Date.now() - 1000, sig)).toBe(false);
  });
});
