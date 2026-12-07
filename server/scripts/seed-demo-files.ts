import { deflateRawSync } from "node:zlib";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { Product } from "../src/models/index.js";
import { storageConfigured } from "../src/config/env.js";
import { buildKey, headObject, putObject } from "../src/services/storage.service.js";

/**
 * Uploads a small valid sample ZIP to your private bucket for every `demo-*` product that has no file yet, and registers it
 * as the current version. Works with STORAGE_DRIVER=local (files in ./storage) or the S3_* variables. Run: npm run seed:demo-files
 */
if (!storageConfigured()) { console.error("No file storage configured. Set STORAGE_DRIVER=local (easiest for testing) or the S3_* variables in .env: nothing uploaded."); process.exit(1); }

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** Minimal single-file ZIP (deflate). */
function makeZip(name: string, text: string): Buffer {
  const data = Buffer.from(text), comp = deflateRawSync(data), nm = Buffer.from(name), crc = crc32(data);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nm.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(8, 10);
  cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(nm.length, 28);
  const offset = local.length + nm.length + comp.length, cenSize = cen.length + nm.length;
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(cenSize, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([local, nm, comp, cen, nm, end]);
}

await connectDB();
for (const p of await Product.find({ slug: /^demo-/ })) {
  const cur = p.versions.find((v) => v.version === p.version);
  if (cur?.storageKey && (await headObject(cur.storageKey))) { console.log(`${p.slug}: file already uploaded`); continue; }
  const fileName = `${p.slug}-${p.version}.zip`;
  const zip = makeZip("README.txt", `${p.name} v${p.version}\nThis is a DEMO download used to test the Cyantra purchase flow.\nIt is not real software.\n`);
  const key = buildKey(p.slug, p.version, fileName);
  await putObject(key, zip, "application/zip");
  const entry = { version: p.version, storageKey: key, fileName, sizeBytes: zip.length, contentType: "application/zip", releasedAt: new Date(), available: true };
  const i = p.versions.findIndex((v) => v.version === p.version);
  if (i >= 0) Object.assign(p.versions[i], entry); else p.versions.push(entry);
  await p.save();
  console.log(`${p.slug}: uploaded ${fileName} (${zip.length} bytes)`);
}
await disconnectDB();
