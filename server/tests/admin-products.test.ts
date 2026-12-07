import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { Types } from "mongoose";
import { createApp } from "../src/app.js";
import { License, Order, Product, User, AuditLog } from "../src/models/index.js";
import { hashPassword, signAccess } from "../src/services/auth.service.js";
import * as storage from "../src/services/storage.service.js";

const app = createApp();
afterEach(() => vi.restoreAllMocks());
const uid = new Types.ObjectId();
const cookieFor = (role: "admin" | "customer") => {
  vi.spyOn(User, "findById").mockReturnValue({ select: async () => ({ _id: uid, name: "A", email: "a@x.co", role, status: "active", emailVerified: true }) } as never);
  vi.spyOn(AuditLog, "create").mockResolvedValue({} as never);
  return [`cy_at=${signAccess({ sub: String(uid), role })}`];
};
const valid = { name: "Demo Tool", description: "A tool that does a thing well.", deliveryType: "download", features: ["Fast"], supportedOS: ["windows"], activationLimit: 2, publish: true,
  durationOptions: [{ months: 1, amount: 500 }, { months: 12, amount: 4000 }] };

describe("admin login", () => {
  const withUser = async (role: string) => vi.spyOn(User, "findOne").mockReturnValue({ select: async () => ({ _id: uid, name: "A", email: "a@x.co", role, status: "active", emailVerified: true, tokenVersion: 0, passwordHash: await hashPassword("GoodPassw0rd!") }) } as never);
  it("lets an admin in", async () => {
    await withUser("admin"); vi.spyOn(User, "updateOne").mockResolvedValue({} as never);
    const r = await request(app).post("/api/auth/admin-login").send({ email: "a@x.co", password: "GoodPassw0rd!" });
    expect(r.status).toBe(200); expect(r.body.user.role).toBe("admin");
  }, 20000);
  it("rejects a valid customer on the admin form with the same error as a wrong password", async () => {
    await withUser("customer");
    const asCustomer = await request(app).post("/api/auth/admin-login").send({ email: "a@x.co", password: "GoodPassw0rd!" });
    const wrong = await request(app).post("/api/auth/admin-login").send({ email: "a@x.co", password: "WrongPassw0rd!" });
    expect(asCustomer.status).toBe(401); expect(asCustomer.body).toEqual(wrong.body);
    expect(asCustomer.headers["set-cookie"]).toBeUndefined();
  }, 20000);
});

describe("admin adds a product", () => {
  it("creates an active product with priced durations that the public list will show", async () => {
    const cookie = cookieFor("admin");
    vi.spyOn(Product, "exists").mockResolvedValue(null as never);
    vi.spyOn(Product, "findOne").mockReturnValue({ sort: () => ({ select: () => ({ lean: async () => ({ sortOrder: 4 }) }) }) } as never);
    const create = vi.spyOn(Product, "create").mockImplementation((async (d: any) => ({ _id: new Types.ObjectId(), ...d, versions: [], images: d.images })) as never);
    const r = await request(app).post("/api/admin/products").set("Cookie", cookie).send(valid);
    expect(r.status).toBe(201);
    const doc = create.mock.calls[0][0] as any;
    expect(doc).toMatchObject({ name: "Demo Tool", slug: "demo-tool", status: "active", sortOrder: 5, deliveryType: "download", defaultCurrency: "USD" });
    expect(doc.skuCode).toMatch(/^[A-Z0-9]{4}$/);
    expect(doc.durationOptions.map((o: any) => [o.months, o.prices[0].amount])).toEqual([[1, 500], [12, 4000]]);
    expect(doc.prices[0].amount).toBe(4000);
  });
  it("saves as draft (hidden) when publish is off", async () => {
    const cookie = cookieFor("admin");
    vi.spyOn(Product, "exists").mockResolvedValue(null as never);
    vi.spyOn(Product, "findOne").mockReturnValue({ sort: () => ({ select: () => ({ lean: async () => null }) }) } as never);
    const create = vi.spyOn(Product, "create").mockImplementation((async (d: any) => ({ _id: new Types.ObjectId(), ...d })) as never);
    await request(app).post("/api/admin/products").set("Cookie", cookie).send({ ...valid, publish: false });
    expect((create.mock.calls[0][0] as any).status).toBe("draft");
  });
  it("validates input and refuses duplicates", async () => {
    const cookie = cookieFor("admin");
    expect((await request(app).post("/api/admin/products").set("Cookie", cookie).send({ ...valid, durationOptions: [] })).status).toBe(400);
    expect((await request(app).post("/api/admin/products").set("Cookie", cookie).send({ ...valid, image: "javascript:alert(1)" })).status).toBe(400);
    expect((await request(app).post("/api/admin/products").set("Cookie", cookie).send({ ...valid, name: "" })).status).toBe(400);
    vi.spyOn(Product, "exists").mockResolvedValue({ _id: uid } as never);
    expect((await request(app).post("/api/admin/products").set("Cookie", cookie).send(valid)).status).toBe(409);
  });
  it("is admin-only", async () => {
    expect((await request(app).post("/api/admin/products").set("Cookie", cookieFor("customer")).send(valid)).status).toBe(403);
    expect((await request(app).post("/api/admin/products").send(valid)).status).toBe(401);
    expect((await request(app).delete(`/api/admin/products/${uid}`)).status).toBe(401);
  });
});

describe("admin removes a product", () => {
  const product = (over = {}) => ({ _id: uid, name: "P", slug: "p", status: "active", versions: [{ version: "1.0.0", storageKey: "products/p/1.0.0/x.zip" }], save: vi.fn(), deleteOne: vi.fn(), ...over });
  it("deletes an unsold product and its stored files", async () => {
    const cookie = cookieFor("admin"); const p = product();
    vi.spyOn(Product, "findById").mockResolvedValue(p as never);
    vi.spyOn(Order, "countDocuments").mockResolvedValue(0 as never); vi.spyOn(License, "countDocuments").mockResolvedValue(0 as never);
    const del = vi.spyOn(storage, "deleteObject").mockResolvedValue(undefined as never);
    const r = await request(app).delete(`/api/admin/products/${uid}`).set("Cookie", cookie);
    expect(r.body).toMatchObject({ removed: true, archived: false });
    expect(p.deleteOne).toHaveBeenCalled(); expect(del).toHaveBeenCalledWith("products/p/1.0.0/x.zip");
  });
  it("archives instead of deleting when customers have bought it, so their licences stay intact", async () => {
    const cookie = cookieFor("admin"); const p = product();
    vi.spyOn(Product, "findById").mockResolvedValue(p as never);
    vi.spyOn(Order, "countDocuments").mockResolvedValue(3 as never); vi.spyOn(License, "countDocuments").mockResolvedValue(3 as never);
    const del = vi.spyOn(storage, "deleteObject");
    const r = await request(app).delete(`/api/admin/products/${uid}`).set("Cookie", cookie);
    expect(r.body).toMatchObject({ removed: false, archived: true });
    expect(p.status).toBe("archived"); expect(p.save).toHaveBeenCalled();
    expect(p.deleteOne).not.toHaveBeenCalled(); expect(del).not.toHaveBeenCalled();
  });
});

describe("public product list only shows live products", () => {
  it("queries status = active, so drafts and archived products stay hidden", async () => {
    const find = vi.spyOn(Product, "find").mockReturnValue({ select: () => ({ sort: () => ({ lean: async () => [] }) }) } as never);
    await request(app).get("/api/products");
    expect(find.mock.calls[0][0]).toMatchObject({ status: "active" });
  });
});
