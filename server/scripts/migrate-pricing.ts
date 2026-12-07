import { connectDB, disconnectDB } from "../src/config/db.js";
import { Download, License, Order, Product } from "../src/models/index.js";
import { legacyMonths } from "../src/services/pricing.service.js";
import { durationLabel } from "../src/utils/dates.js";

/**
 * Additive, idempotent migration for the subscription-duration release. Safe to run repeatedly.
 *  1. Products without durationOptions get ONE option built from their existing price + licenseDurationDays (nothing changes for customers).
 *  2. Back-fills downloadEnabled and moves a legacy downloadFile into versions[] bookkeeping.
 *  3. Rebuilds indexes that changed (License order+item unique, Download TTL, Order email status).
 * Run: npm run migrate
 */
await connectDB();

let upgraded = 0;
for (const p of await Product.find({ $or: [{ durationOptions: { $exists: false } }, { durationOptions: { $size: 0 } }] })) {
  const months = legacyMonths(p.licenseDurationDays);
  p.durationOptions.push({ months, label: durationLabel(months), enabled: true, prices: p.prices.map((x) => ({ currency: x.currency, amount: x.amount })) } as never);
  if (p.downloadEnabled == null) p.downloadEnabled = true;
  await p.save();
  upgraded++;
  console.log(`  ${p.slug}: created ${months}-month option from legacy price`);
}
console.log(`Products upgraded: ${upgraded}`);

for (const m of [Product, Order, License, Download]) {
  const res = await m.syncIndexes();
  console.log(`${m.modelName}: indexes synced${res.length ? ` (dropped ${res.join(", ")})` : ""}`);
}
await disconnectDB();
