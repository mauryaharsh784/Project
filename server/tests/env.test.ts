import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env.js";

describe("parseEnv", () => {
  it("applies development defaults", () => {
    const e = parseEnv({ NODE_ENV: "development" } as NodeJS.ProcessEnv);
    expect(e.PORT).toBe(5000);
    expect(e.PAYPAL_ENV).toBe("sandbox");
  });
  it("rejects short secrets", () => {
    expect(() => parseEnv({ JWT_ACCESS_SECRET: "short" } as NodeJS.ProcessEnv)).toThrow(/JWT_ACCESS_SECRET/);
  });
  it("refuses to boot in production with dev-only secrets", () => {
    expect(() => parseEnv({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toThrow(/dev-only/);
  });
  it("accepts production with real secrets", () => {
    const s = "x".repeat(48);
    const e = parseEnv({ NODE_ENV: "production", JWT_ACCESS_SECRET: s, JWT_REFRESH_SECRET: s + "y", LICENSE_HASH_PEPPER: s + "z", LICENSE_ENCRYPTION_KEY: s + "k" } as NodeJS.ProcessEnv);
    expect(e.NODE_ENV).toBe("production");
  });
  it("also requires a real LICENSE_ENCRYPTION_KEY in production", () => {
    const s = "x".repeat(48);
    expect(() => parseEnv({ NODE_ENV: "production", JWT_ACCESS_SECRET: s, JWT_REFRESH_SECRET: s + "y", LICENSE_HASH_PEPPER: s + "z" } as NodeJS.ProcessEnv)).toThrow(/dev-only/);
  });
});
