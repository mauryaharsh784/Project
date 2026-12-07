import { describe, expect, it } from "vitest";
import { decryptKey, encryptKey, generateLicenseKey, hashLicenseKey, keyLast4, maskKey, normaliseKey } from "../src/utils/licenseKey.js";

describe("licence keys", () => {
  it("uses the CYAN-SKU-XXXX-XXXX-XXXX format with an unambiguous alphabet", () => {
    const k = generateLicenseKey("site");
    expect(k).toMatch(/^CYAN-SITE-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/);
  });
  it("generates unique keys", () => {
    const set = new Set(Array.from({ length: 5000 }, () => generateLicenseKey("SITE")));
    expect(set.size).toBe(5000);
  });
  it("hashes deterministically, ignoring case and whitespace, and never equals the key", () => {
    const k = generateLicenseKey("MALW");
    expect(hashLicenseKey(k)).toBe(hashLicenseKey(` ${k.toLowerCase()} `));
    expect(hashLicenseKey(k)).not.toContain(k);
    expect(hashLicenseKey(k)).toHaveLength(64);
    expect(hashLicenseKey(k)).not.toBe(hashLicenseKey(generateLicenseKey("MALW")));
  });
  it("encrypts reversibly, with a fresh IV each time, and detects tampering", () => {
    const k = generateLicenseKey("SITE");
    const a = encryptKey(k), b = encryptKey(k);
    expect(a).not.toBe(b);
    expect(a).not.toContain(k);
    expect(decryptKey(a)).toBe(normaliseKey(k));
    const bad = Buffer.from(a, "base64"); bad[bad.length - 1] ^= 1;
    expect(() => decryptKey(bad.toString("base64"))).toThrow();
  });
  it("masks all but the last four characters", () => {
    const k = generateLicenseKey("SITE");
    expect(maskKey(keyLast4(k), "SITE")).toBe(`CYAN-SITE-••••-••••-${k.slice(-4)}`);
  });
});
