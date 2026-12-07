import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { User } from "../src/models/index.js";

const app = createApp();
const CODE = "test-admin-code-123456";
const body = (extra: object = {}) => ({ name: "Ada Admin", email: "ada.admin@example.com", password: "GoodPassw0rd!", ...extra });
afterEach(() => vi.restoreAllMocks());

describe("register: user vs admin account", () => {
  const stubCreate = () => {
    vi.spyOn(User, "exists").mockResolvedValue(null as never);
    vi.spyOn(User, "updateOne").mockResolvedValue({} as never);
    return vi.spyOn(User, "create").mockResolvedValue({ _id: "u1", name: "Ada", email: "ada.admin@example.com" } as never);
  };
  it("a normal sign-up always creates a customer, even if the client sends role fields", async () => {
    const create = stubCreate();
    const r = await request(app).post("/api/auth/register").send(body({ role: "admin", accountType: "user" }));
    expect(r.status).toBe(201);
    expect((create.mock.calls[0][0] as any).role).toBeUndefined(); // schema default = customer
  });
  it("admin sign-up with the correct code creates an admin", async () => {
    const create = stubCreate();
    const r = await request(app).post("/api/auth/register").send(body({ accountType: "admin", adminCode: CODE }));
    expect(r.status).toBe(201);
    expect((create.mock.calls[0][0] as any).role).toBe("admin");
  }, 20000);
  it("refuses admin sign-up with a wrong or missing code, creating nothing", async () => {
    const create = stubCreate();
    for (const adminCode of ["nope", "", undefined, CODE + "x"]) {
      const r = await request(app).post("/api/auth/register").send(body({ accountType: "admin", adminCode }));
      expect(r.status).toBe(403);
    }
    expect(create).not.toHaveBeenCalled();
  });
  it("is disabled entirely when ADMIN_SIGNUP_CODE is not configured", async () => {
    const create = stubCreate();
    const saved = env.ADMIN_SIGNUP_CODE;
    (env as { ADMIN_SIGNUP_CODE?: string }).ADMIN_SIGNUP_CODE = undefined;
    try {
      const r = await request(app).post("/api/auth/register").send(body({ accountType: "admin", adminCode: CODE }));
      expect(r.status).toBe(403);
      expect(r.body.error.message).toMatch(/turned off/i);
      expect(create).not.toHaveBeenCalled();
    } finally { (env as { ADMIN_SIGNUP_CODE?: string }).ADMIN_SIGNUP_CODE = saved; }
  });
  it("does not reveal whether an email is registered when the code is correct", async () => {
    vi.spyOn(User, "exists").mockResolvedValue({ _id: "x" } as never);
    const create = vi.spyOn(User, "create");
    const r = await request(app).post("/api/auth/register").send(body({ accountType: "admin", adminCode: CODE }));
    expect(r.status).toBe(201); expect(create).not.toHaveBeenCalled();
  });
});
