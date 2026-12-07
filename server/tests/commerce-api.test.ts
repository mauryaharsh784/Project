import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { Types } from "mongoose";
import { createApp } from "../src/app.js";
import { Download, License, Order, Product, User } from "../src/models/index.js";
import { signAccess, hashPassword } from "../src/services/auth.service.js";
import { stripeProvider } from "../src/services/payments/stripe.provider.js";
import * as storage from "../src/services/storage.service.js";
import { currentFile, redeemDownload } from "../src/services/download.service.js";
import { licenseState } from "../src/services/license.service.js";
import { sha256 } from "../src/utils/crypto.js";

const app = createApp();
afterEach(() => vi.restoreAllMocks());
const oid = () => new Types.ObjectId();
const uid = oid();

const loginAs = (role: "customer" | "admin" = "customer", status = "active") => {
  vi.spyOn(User, "findById").mockReturnValue({ select: async () => ({ _id: uid, name: "Ada", email: "ada@example.com", role, status, emailVerified: true }) } as never);
  return [`cy_at=${signAccess({ sub: String(uid), role })}`];
};

describe("auth", () => {
  it("validates registration input", async () => {
    const r = await request(app).post("/api/auth/register").send({ name: "A", email: "bad", password: "weak" });
    expect(r.status).toBe(400);
    expect([...new Set(r.body.error.details.map((d: any) => d.field))].sort()).toEqual(["email", "name", "password"]);
  });
  it("registration responds identically for new and existing emails (no enumeration)", async () => {
    vi.spyOn(User, "exists").mockResolvedValue({ _id: oid() } as never);
    const create = vi.spyOn(User, "create");
    const body = { name: "Ada Lovelace", email: "ada@example.com", password: "GoodPassw0rd!" };
    const existing = await request(app).post("/api/auth/register").send(body);
    expect(existing.status).toBe(201);
    expect(create).not.toHaveBeenCalled();
    vi.spyOn(User, "exists").mockResolvedValue(null as never);
    vi.spyOn(User, "create").mockResolvedValue({ _id: oid(), name: "Ada", email: "ada@example.com" } as never);
    vi.spyOn(User, "updateOne").mockResolvedValue({} as never);
    const fresh = await request(app).post("/api/auth/register").send(body);
    expect(fresh.status).toBe(201);
    expect(fresh.body).toEqual(existing.body);
  });
  it("logs in with correct credentials, setting HttpOnly cookies and no password hash", async () => {
    vi.spyOn(User, "findOne").mockReturnValue({ select: async () => ({ _id: uid, name: "Ada", email: "ada@example.com", role: "customer", status: "active", emailVerified: true, tokenVersion: 0, passwordHash: await hashPassword("GoodPassw0rd!") }) } as never);
    vi.spyOn(User, "updateOne").mockResolvedValue({} as never);
    const r = await request(app).post("/api/auth/login").send({ email: "ada@example.com", password: "GoodPassw0rd!" });
    expect(r.status).toBe(200);
    expect(r.body.user).toMatchObject({ email: "ada@example.com", role: "customer" });
    expect(JSON.stringify(r.body)).not.toMatch(/passwordHash|tokenVersion/);
    const cookies = r.headers["set-cookie"] as unknown as string[];
    expect(cookies).toHaveLength(2);
    for (const c of cookies) expect(c).toMatch(/HttpOnly/i);
    expect(cookies.some((c) => c.startsWith("cy_rt=") && /Path=\/api\/auth/.test(c))).toBe(true);
  }, 20000);
  it("gives the same error for wrong password and unknown email", async () => {
    vi.spyOn(User, "findOne").mockReturnValue({ select: async () => null } as never);
    const a = await request(app).post("/api/auth/login").send({ email: "nobody@example.com", password: "whatever12345" });
    vi.spyOn(User, "findOne").mockReturnValue({ select: async () => ({ passwordHash: await hashPassword("RightPassw0rd"), status: "active" }) } as never);
    const b = await request(app).post("/api/auth/login").send({ email: "ada@example.com", password: "WrongPassw0rd" });
    expect([a.status, b.status]).toEqual([401, 401]);
    expect(a.body).toEqual(b.body);
  }, 20000);
  it("/auth/me returns null user when logged out, and the user when logged in", async () => {
    expect((await request(app).get("/api/auth/me")).body).toEqual({ user: null });
    const me = await request(app).get("/api/auth/me").set("Cookie", loginAs());
    expect(me.body.user).toMatchObject({ email: "ada@example.com" });
  });
  it("rejects tampered or suspended sessions", async () => {
    expect((await request(app).get("/api/orders").set("Cookie", ["cy_at=garbage"])).status).toBe(401);
    expect((await request(app).get("/api/orders").set("Cookie", loginAs("customer", "suspended"))).status).toBe(401);
  });
});

describe("access control", () => {
  it.each([["get", "/api/orders"], ["get", "/api/licenses"], ["post", "/api/checkout"], ["post", `/api/licenses/${oid()}/download`], ["get", "/api/downloads/abc"], ["get", "/api/admin/orders"]] as const)("%s %s requires login", async (m, path) => {
    expect((await (request(app) as any)[m](path)).status).toBe(401);
  });
  it("blocks customers from every admin route", async () => {
    const cookie = loginAs("customer");
    for (const path of ["/api/admin/stats", "/api/admin/orders", "/api/admin/licenses", "/api/admin/products", "/api/admin/downloads"]) {
      expect((await request(app).get(path).set("Cookie", cookie)).status).toBe(403);
    }
    expect((await request(app).post(`/api/admin/licenses/${oid()}/revoke`).set("Cookie", cookie).send({ reason: "nope" })).status).toBe(403);
  });
  it("admin can reach admin routes", async () => {
    vi.spyOn(Product, "find").mockReturnValue({ sort: () => ({ lean: async () => [] }) } as never);
    expect((await request(app).get("/api/admin/products").set("Cookie", loginAs("admin"))).status).toBe(200);
  });
  it("unknown API paths are still 404 (not 401)", async () => {
    expect((await request(app).get("/api/does-not-exist")).status).toBe(404);
  });
  it("a licence the user doesn't own is not found when asking for a download", async () => {
    vi.spyOn(License, "findOne").mockResolvedValue(null as never);
    expect((await request(app).post(`/api/licenses/${oid()}/download`).set("Cookie", loginAs())).status).toBe(404);
  });
});

describe("checkout", () => {
  const product = {
    _id: oid(), name: "Cyantra SiteGuard", slug: "siteguard", skuCode: "SITE", status: "active", defaultCurrency: "USD", prices: [{ currency: "USD", amount: 7900 }], licenseDurationDays: 365,
    durationOptions: [{ months: 1, enabled: true, prices: [{ currency: "USD", amount: 1000 }] }, { months: 6, enabled: true, prices: [{ currency: "USD", amount: 4500 }] }, { months: 3, enabled: false, prices: [{ currency: "USD", amount: 2500 }] }],
    customDuration: { enabled: false },
  };
  const setup = () => {
    vi.spyOn(User, "findById").mockReturnValue({ select: async () => ({ _id: uid, name: "Ada", email: "ada@example.com", role: "customer", status: "active", emailVerified: true }) } as never);
    vi.spyOn(Product, "findOne").mockResolvedValue(product as never);
    const create = vi.spyOn(Order, "create").mockImplementation((async (d: any) => ({ ...d, _id: oid(), save: async () => {} })) as never);
    const stripe = vi.spyOn(stripeProvider, "createCheckout").mockResolvedValue({ id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1" });
    return { create, stripe, cookie: [`cy_at=${signAccess({ sub: String(uid), role: "customer" })}`] };
  };

  it("charges the SERVER-side price for the chosen duration and ignores any client-sent amount", async () => {
    const { create, stripe, cookie } = setup();
    const r = await request(app).post("/api/checkout").set("Cookie", cookie).send({ product: "siteguard", months: 6, amount: 1, total: 1, price: 1 });
    expect(r.status).toBe(201);
    expect(r.body.url).toBe("https://checkout.stripe.com/c/pay/cs_test_1");
    const order = create.mock.calls[0][0] as any;
    expect(order).toMatchObject({ total: 4500, subtotal: 4500, currency: "USD", status: "pending", provider: "stripe" });
    expect(order.items[0]).toMatchObject({ unitAmount: 4500, durationMonths: 6 });
    expect(stripe.mock.calls[0][0]).toMatchObject({ amount: 4500, currency: "USD", userId: String(uid) });
  });
  it("rejects disabled, unknown and malformed durations without creating an order", async () => {
    const { create, cookie } = setup();
    for (const months of [3, 5, 0, -1, 1.5, "abc", 999]) {
      const r = await request(app).post("/api/checkout").set("Cookie", cookie).send({ product: "siteguard", months });
      expect(r.status).toBe(400);
    }
    expect(create).not.toHaveBeenCalled();
  });
  it("404s for an unknown product and never creates an order", async () => {
    const { create, cookie } = setup();
    vi.spyOn(Product, "findOne").mockResolvedValue(null as never);
    expect((await request(app).post("/api/checkout").set("Cookie", cookie).send({ product: "ghost", months: 1 })).status).toBe(404);
    expect(create).not.toHaveBeenCalled();
  });
  it("marks the order failed and tells the user nothing was charged when Stripe errors", async () => {
    const { cookie } = setup();
    vi.spyOn(stripeProvider, "createCheckout").mockRejectedValue(new Error("stripe 500"));
    const upd = vi.spyOn(Order, "updateOne").mockResolvedValue({} as never);
    const r = await request(app).post("/api/checkout").set("Cookie", cookie).send({ product: "siteguard", months: 1 });
    expect(r.status).toBe(502);
    expect(r.body.error.message).toMatch(/Nothing was charged/);
    expect(upd.mock.calls[0][1]).toMatchObject({ status: "failed" });
  });
});

describe("order & licence visibility", () => {
  const baseOrder = { _id: oid(), orderNumber: "CYN-1", status: "pending", total: 4500, currency: "USD", items: [], createdAt: new Date() };
  it("never returns a licence key before the payment is verified and fulfilled", async () => {
    vi.spyOn(Order, "findOne").mockReturnValue({ lean: async () => baseOrder } as never);
    const lic = vi.spyOn(License, "findOne");
    const r = await request(app).get("/api/orders/CYN-1").set("Cookie", loginAs());
    expect(r.status).toBe(200);
    expect(r.body.license).toBeNull();
    expect(lic).not.toHaveBeenCalled();
    expect(JSON.stringify(r.body)).not.toMatch(/CYAN-/);
  });
  it("scopes order lookup to the signed-in customer", async () => {
    const spy = vi.spyOn(Order, "findOne").mockReturnValue({ lean: async () => null } as never);
    const r = await request(app).get("/api/orders/CYN-1").set("Cookie", loginAs());
    expect(r.status).toBe(404);
    expect(spy.mock.calls[0][0]).toMatchObject({ orderNumber: "CYN-1", user: String(uid) });
  });
});

describe("downloads", () => {
  const license = (over = {}) => ({ _id: oid(), status: "active", expiresAt: new Date(Date.now() + 864e5), product: oid(), user: uid, ...over });
  const product = (over = {}) => ({ _id: oid(), status: "active", deliveryType: "download", downloadEnabled: true, version: "2.0.0", accessUrl: "https://app.example.com",
    versions: [{ version: "2.0.0", storageKey: "products/malwarex/2.0.0/abc-setup.zip", fileName: "setup.zip", sizeBytes: 10, available: true }, { version: "1.0.0", storageKey: "products/malwarex/1.0.0/old.zip", fileName: "old.zip", available: false }], ...over });
  const rec = (over = {}) => ({ _id: oid(), user: uid, license: oid(), version: "2.0.0", fileName: "setup.zip", expiresAt: new Date(Date.now() + 60_000), downloadedAt: null, ...over });
  const arrange = (r: any, l: any, p: any) => {
    vi.spyOn(Download, "findOne").mockReturnValue({ select: async () => r } as never);
    vi.spyOn(License, "findOne").mockResolvedValue(l as never);
    vi.spyOn(Product, "findById").mockResolvedValue(p as never);
    const claim = vi.spyOn(Download, "findOneAndUpdate").mockResolvedValue({} as never);
    const mark = vi.spyOn(Download, "updateOne").mockResolvedValue({} as never);
    return { claim, mark };
  };

  it("serves the current available version file", () => {
    expect(currentFile(product() as never)).toMatchObject({ version: "2.0.0", key: "products/malwarex/2.0.0/abc-setup.zip" });
    expect(currentFile(product({ version: "1.0.0" }) as never)).toBeNull(); // admin disabled that version
    expect(currentFile({ version: "1.0.0", versions: [], downloadFile: { path: "legacy/key.zip", fileName: "k.zip" } } as never)).toMatchObject({ key: "legacy/key.zip" });
  });
  it("redeems once for the owner while the licence is valid", async () => {
    const { claim } = arrange(rec(), license(), product());
    const f = await redeemDownload(String(uid), "token");
    expect(f.key).toBe("products/malwarex/2.0.0/abc-setup.zip");
    expect(claim.mock.calls[0][0]).toMatchObject({ downloadedAt: null }); // atomic single-use claim
  });
  it("refuses another user's link, an expired link and a replayed link", async () => {
    arrange(rec({ user: oid() }), license(), product());
    await expect(redeemDownload(String(uid), "t")).rejects.toMatchObject({ status: 404 });
    arrange(rec({ expiresAt: new Date(Date.now() - 1000) }), license(), product());
    await expect(redeemDownload(String(uid), "t")).rejects.toMatchObject({ status: 410 });
    arrange(rec({ downloadedAt: new Date() }), license(), product());
    await expect(redeemDownload(String(uid), "t")).rejects.toMatchObject({ status: 410 });
    const { claim } = arrange(rec(), license(), product());
    claim.mockResolvedValue(null as never); // lost the race to a parallel request
    await expect(redeemDownload(String(uid), "t")).rejects.toMatchObject({ status: 410 });
  });
  it("re-checks the licence at download time: expired or revoked after the link was issued", async () => {
    const { mark } = arrange(rec(), license({ expiresAt: new Date(Date.now() - 1000) }), product());
    await expect(redeemDownload(String(uid), "t")).rejects.toMatchObject({ status: 403 });
    expect(mark.mock.calls[0][1]).toMatchObject({ outcome: "blocked" });
    arrange(rec(), license({ status: "revoked" }), product());
    await expect(redeemDownload(String(uid), "t")).rejects.toThrow(/revoked/);
  });
  it("honours the admin 'downloads disabled' switch", async () => {
    arrange(rec(), license(), product({ downloadEnabled: false }));
    await expect(redeemDownload(String(uid), "t")).rejects.toMatchObject({ status: 403 });
  });
  it("hashes the token it looks up (raw tokens are never stored)", async () => {
    arrange(rec(), license(), product());
    await redeemDownload(String(uid), "plain-token");
    expect((Download.findOne as any).mock.calls[0][0]).toEqual({ tokenHash: sha256("plain-token") });
  });
  it("licence state is derived from dates, so expiry takes effect immediately", () => {
    expect(licenseState({ status: "active", expiresAt: new Date(Date.now() + 1000) })).toBe("active");
    expect(licenseState({ status: "active", expiresAt: new Date(Date.now() - 1000) })).toBe("expired");
    expect(licenseState({ status: "revoked", expiresAt: new Date(Date.now() + 1e9) })).toBe("revoked");
  });
});

describe("admin file upload safety", () => {
  const cookie = () => loginAs("admin");
  const p = { _id: oid(), slug: "malwarex" };
  it("rejects disallowed file types and oversize files before issuing an upload URL", async () => {
    vi.spyOn(Product, "findById").mockResolvedValue(p as never);
    const sign = vi.spyOn(storage, "presignUpload");
    const c = cookie();
    const bad = await request(app).post(`/api/admin/products/${p._id}/upload-url`).set("Cookie", c).send({ version: "1.0.0", fileName: "evil.php", sizeBytes: 10 });
    expect(bad.status).toBe(400);
    const big = await request(app).post(`/api/admin/products/${p._id}/upload-url`).set("Cookie", c).send({ version: "1.0.0", fileName: "setup.zip", sizeBytes: 50 * 1024 ** 3 });
    expect(big.status).toBe(400);
    expect(sign).not.toHaveBeenCalled();
  });
  it("issues a presigned PUT under the product's private prefix", async () => {
    vi.spyOn(Product, "findById").mockResolvedValue(p as never);
    vi.spyOn(storage, "presignUpload").mockResolvedValue("https://bucket.example/signed");
    const r = await request(app).post(`/api/admin/products/${p._id}/upload-url`).set("Cookie", cookie()).send({ version: "1.2.0", fileName: "My Setup.zip", sizeBytes: 1000 });
    expect(r.status).toBe(200);
    expect(r.body.storageKey).toMatch(/^products\/malwarex\/1\.2\.0\/[0-9a-f]{16}-My_Setup\.zip$/);
  });
  it("refuses to register a storage key outside the product's prefix (path traversal)", async () => {
    vi.spyOn(Product, "findById").mockResolvedValue(p as never);
    const head = vi.spyOn(storage, "headObject");
    const r = await request(app).post(`/api/admin/products/${p._id}/versions`).set("Cookie", cookie()).send({ version: "1.0.0", fileName: "a.zip", storageKey: "products/other/1.0.0/a.zip" });
    expect(r.status).toBe(400);
    expect(head).not.toHaveBeenCalled();
  });
});
