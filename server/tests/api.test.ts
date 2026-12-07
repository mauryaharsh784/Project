import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { Product, Subscriber, SupportTicket } from "../src/models/index.js";
import { stripOperators } from "../src/middleware/sanitize.js";

const app = createApp();
afterEach(() => vi.restoreAllMocks());

const chain = (rows: unknown[]) => ({ select: () => ({ sort: () => ({ lean: async () => rows }) }) });

describe("platform", () => {
  it("reports health", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.service).toBe("cyantra-api");
  });
  it("sets security headers and hides Express", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });
  it("returns JSON 404s", async () => {
    const res = await request(app).get("/api/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/not found/i);
  });
  it("rejects disallowed CORS origins", async () => {
    const res = await request(app).get("/api/health").set("Origin", "https://evil.example");
    expect(res.status).toBe(403);
  });
  it("rejects malformed JSON", async () => {
    const res = await request(app).post("/api/contact").set("Content-Type", "application/json").send("{bad");
    expect(res.status).toBe(400);
  });
});

describe("products", () => {
  it("lists active products", async () => {
    const spy = vi.spyOn(Product, "find").mockReturnValue(chain([{ name: "SiteGuard", slug: "siteguard" }]) as never);
    const res = await request(app).get("/api/products?os=web");
    expect(res.status).toBe(200);
    expect(res.body.products).toHaveLength(1);
    expect(spy.mock.calls[0][0]).toMatchObject({ status: "active", supportedOS: "web" });
  });
  it("rejects unknown filter values", async () => {
    expect((await request(app).get("/api/products?os=amiga")).status).toBe(400);
  });
  it("neutralises operator injection in the search query", async () => {
    const spy = vi.spyOn(Product, "find").mockReturnValue(chain([]) as never);
    const res = await request(app).get("/api/products?q[$ne]=x");
    expect(res.status).toBe(400); // q must be a string once the operator key is stripped
    expect(spy).not.toHaveBeenCalled();
  });
  it("escapes regex characters in search", async () => {
    const spy = vi.spyOn(Product, "find").mockReturnValue(chain([]) as never);
    await request(app).get("/api/products?q=.*(");
    const q = spy.mock.calls[0][0] as unknown as { $or: { name: RegExp }[] };
    expect(q.$or[0].name.source).toBe("\\.\\*\\(");
  });
  it("404s for unknown slug", async () => {
    vi.spyOn(Product, "findOne").mockReturnValue({ select: () => ({ lean: async () => null }) } as never);
    expect((await request(app).get("/api/products/ghost")).status).toBe(404);
  });
});

describe("contact and newsletter", () => {
  const valid = { name: "Grace Hopper", email: "grace@example.com", subject: "Demo please", message: "We would like a demo for our team.", category: "demo" };
  it("creates a ticket", async () => {
    const spy = vi.spyOn(SupportTicket, "create").mockResolvedValue({ ticketNumber: "TKT-1" } as never);
    const res = await request(app).post("/api/contact").send(valid);
    expect(res.status).toBe(201);
    expect(res.body.ticketNumber).toBe("TKT-1");
    expect(spy).toHaveBeenCalledOnce();
  });
  it("returns field-level errors", async () => {
    const res = await request(app).post("/api/contact").send({ ...valid, email: "bad", message: "short" });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(["email", "message"]);
  });
  it("rejects markup in names", async () => {
    expect((await request(app).post("/api/contact").send({ ...valid, name: "<script>x</script>" })).status).toBe(400);
  });
  it("silently drops honeypot submissions", async () => {
    const spy = vi.spyOn(SupportTicket, "create");
    const res = await request(app).post("/api/contact").send({ ...valid, website: "http://spam" });
    expect(res.status).toBe(201);
    expect(spy).not.toHaveBeenCalled();
  });
  it("subscribes idempotently", async () => {
    const spy = vi.spyOn(Subscriber, "updateOne").mockReturnValue({ exec: async () => ({}) , then: (r: (v: unknown) => void) => r({}) } as never);
    const res = await request(app).post("/api/newsletter").send({ email: "News@Example.com" });
    expect(res.status).toBe(201);
    expect(spy.mock.calls[0][0]).toEqual({ email: "news@example.com" });
  });
  it("validates newsletter email", async () => {
    expect((await request(app).post("/api/newsletter").send({ email: "x" })).status).toBe(400);
  });
});

describe("stripOperators", () => {
  it("removes $ and dotted keys recursively", () => {
    expect(stripOperators({ a: 1, $where: "x", b: { "c.d": 2, e: [{ $gt: 1, f: 3 }] } })).toEqual({ a: 1, b: { e: [{ f: 3 }] } });
  });
});
