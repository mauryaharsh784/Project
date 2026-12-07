import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt } from "node:crypto";
import { env } from "../config/env.js";
import { sha256 } from "./crypto.js";

/** 32 symbols, no 0/O/1/I/L/U: unambiguous when read aloud or typed. 12 symbols = 60 bits of entropy per key. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const GROUPS = 3;
const GROUP_LEN = 4;

/** CYAN-<SKU>-XXXX-XXXX-XXXX using crypto.randomInt (uniform, no modulo bias). */
export function generateLicenseKey(skuCode: string): string {
  const groups = Array.from({ length: GROUPS }, () =>
    Array.from({ length: GROUP_LEN }, () => ALPHABET[randomInt(ALPHABET.length)]).join(""),
  );
  return ["CYAN", skuCode.toUpperCase(), ...groups].join("-");
}

export const normaliseKey = (key: string) => key.trim().toUpperCase().replace(/\s+/g, "");
export const hashLicenseKey = (key: string) => sha256(normaliseKey(key), env.LICENSE_HASH_PEPPER);
export const keyLast4 = (key: string) => normaliseKey(key).slice(-4);
export const maskKey = (last4: string, skuCode: string) => `CYAN-${skuCode}-••••-••••-${last4}`;

const aesKey = () => createHash("sha256").update(env.LICENSE_ENCRYPTION_KEY).digest();

/** AES-256-GCM. Output: base64(iv[12] | tag[16] | ciphertext). Lets the *owner* re-view their key; the DB alone cannot reveal it. */
export function encryptKey(key: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", aesKey(), iv);
  const ct = Buffer.concat([c.update(normaliseKey(key), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}

export function decryptKey(blob: string): string {
  const buf = Buffer.from(blob, "base64");
  const d = createDecipheriv("aes-256-gcm", aesKey(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8");
}
