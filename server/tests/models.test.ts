import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { Activation, AuditLog, Download, License, Order, Payment, Product, SupportTicket, User, Subscriber } from "../src/models/index.js";

const oid = () => new Types.ObjectId();
const hasIndex = (model: { schema: { indexes(): unknown[][] } }, keys: Record<string, unknown>, unique = false) =>
  model.schema.indexes().some(([k, o]) => JSON.stringify(k) === JSON.stringify(keys) && (!unique || (o as { unique?: boolean }).unique));

const validProduct = () => ({
  name: "Test", slug: "test-product", skuCode: "TEST", description: "A product",
  prices: [{ currency: "USD", amount: 1000 }], licenseDurationDays: 365, activationLimit: 1, deliveryType: "saas",
});

describe("User", () => {
  it("validates and hides secrets in JSON", () => {
    const u = new User({ name: "Ada Lovelace", email: "ADA@Example.com", passwordHash: "hash" });
    expect(u.validateSync()).toBeUndefined();
    expect(u.email).toBe("ada@example.com");
    expect(u.role).toBe("customer");
    expect(JSON.stringify(u)).not.toContain("hash");
  });
  it("rejects bad email, role and short name", () => {
    const err = new User({ name: "A", email: "nope", passwordHash: "h", role: "root" }).validateSync();
    expect(Object.keys(err!.errors).sort()).toEqual(["email", "name", "role"]);
  });
  it("enforces unique email", () => expect(hasIndex(User, { email: 1 }, true)).toBe(true));
});

describe("Product", () => {
  it("accepts a valid product", () => expect(new Product(validProduct()).validateSync()).toBeUndefined());
  // pre("validate") hooks only run on async validate() (what save() uses), not validateSync().
  it("requires default currency to have a price", async () => {
    await expect(new Product({ ...validProduct(), defaultCurrency: "EUR" }).validate()).rejects.toThrow(/defaultCurrency/);
  });
  it("rejects duplicate currencies, fractional cents and bad slug/sku", async () => {
    await expect(new Product({ ...validProduct(), prices: [{ currency: "USD", amount: 1 }, { currency: "USD", amount: 2 }] }).validate()).rejects.toThrow(/Duplicate price/);
    expect(new Product({ ...validProduct(), prices: [{ currency: "USD", amount: 10.5 }] }).validateSync()).toBeDefined();
    const bad = new Product({ ...validProduct(), slug: "Bad Slug", skuCode: "TOOLONG" }).validateSync();
    expect(Object.keys(bad!.errors)).toEqual(expect.arrayContaining(["slug", "skuCode"]));
  });
  it("has unique slug and sku", () => {
    expect(hasIndex(Product, { slug: 1 }, true)).toBe(true);
    expect(hasIndex(Product, { skuCode: 1 }, true)).toBe(true);
  });
});

describe("Order and Payment", () => {
  it("validates an order and requires items", () => {
    const base = { orderNumber: "CYN-1", user: oid(), currency: "USD", subtotal: 100, total: 100, provider: "stripe" };
    const item = { product: oid(), productName: "P", skuCode: "SITE", unitAmount: 100, quantity: 1 };
    expect(new Order({ ...base, items: [item] }).validateSync()).toBeUndefined();
    expect(new Order({ ...base, items: [] }).validateSync()?.errors.items).toBeDefined();
  });
  it("blocks replayed webhooks via unique provider indexes", () => {
    expect(hasIndex(Payment, { provider: 1, providerTransactionId: 1 }, true)).toBe(true);
    expect(hasIndex(Payment, { provider: 1, providerEventId: 1 }, true)).toBe(true);
  });
});

describe("License", () => {
  const base = () => ({ keyHash: "h", keyLast4: "ABCD", product: oid(), order: oid(), user: oid(), durationDays: 365, activationLimit: 2, expiresAt: new Date(Date.now() + 864e5) });
  it("validates and defaults to inactive", () => {
    const l = new License(base());
    expect(l.validateSync()).toBeUndefined();
    expect(l.status).toBe("inactive");
  });
  it("rejects activationCount above limit and unknown status", async () => {
    await expect(new License({ ...base(), activationCount: 3 }).validate()).rejects.toThrow(/activationCount/);
    expect(new License({ ...base(), status: "banana" }).validateSync()?.errors.status).toBeDefined();
  });
  it("never selects keyHash by default and has a unique hash index", () => {
    expect(License.schema.path("keyHash").options.select).toBe(false);
    expect(hasIndex(License, { keyHash: 1 }, true)).toBe(true);
  });
  it("isUsable respects status and expiry", () => {
    const l = new License(base()) as unknown as { isUsable(n?: Date): boolean; status: string };
    expect(l.isUsable()).toBe(true);
    expect(l.isUsable(new Date(Date.now() + 10 * 864e5))).toBe(false);
    l.status = "revoked";
    expect(l.isUsable()).toBe(false);
  });
});

describe("Activation, Download, SupportTicket, Subscriber", () => {
  it("prevents duplicate activation per license and device", () => expect(hasIndex(Activation, { license: 1, deviceHash: 1 }, true)).toBe(true));
  it("validates an activation", () => {
    expect(new Activation({ license: oid(), user: oid(), product: oid(), deviceHash: "abc" }).validateSync()).toBeUndefined();
  });
  it("hides download token hash and requires expiry", () => {
    expect(Download.schema.path("tokenHash").options.select).toBe(false);
    expect(new Download({ user: oid(), product: oid(), license: oid(), version: "1", tokenHash: "t" }).validateSync()?.errors.expiresAt).toBeDefined();
  });
  it("validates guest tickets and rejects short messages", () => {
    const t = { ticketNumber: "TKT-1", name: "Guest", email: "g@x.io", subject: "Hello", message: "A long enough message" };
    expect(new SupportTicket(t).validateSync()).toBeUndefined();
    expect(new SupportTicket({ ...t, message: "short" }).validateSync()?.errors.message).toBeDefined();
  });
  it("lowercases subscriber email", () => expect(new Subscriber({ email: "A@B.Co" }).email).toBe("a@b.co"));
});

describe("AuditLog", () => {
  it("validates an entry", () => {
    expect(new AuditLog({ actor: oid(), actorEmail: "a@b.co", action: "license.revoke", entityType: "License", entityId: "1" }).validateSync()).toBeUndefined();
  });
  it("is append-only", async () => {
    await expect(AuditLog.updateOne({}, { action: "x" }).exec()).rejects.toThrow(/append-only/);
    await expect(AuditLog.deleteMany({}).exec()).rejects.toThrow(/append-only/);
  });
});
