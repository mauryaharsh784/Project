import { connectDB, disconnectDB } from "../src/config/db.js";
import { Product } from "../src/models/index.js";

/** Example pricing only. Admins change real prices in Admin > Products. */
const opts = (rows: [number, number][]) => rows.map(([months, amount]) => ({ months, enabled: true, prices: [{ currency: "USD", amount }] }));

const products: Record<string, unknown>[] = [
  {
    name: "Cyantra SiteGuard",
    slug: "siteguard",
    skuCode: "SITE",
    tagline: "Website security and protection",
    description:
      "SiteGuard watches your website for attacks and weaknesses and blocks malicious traffic before it reaches your application. It scans for known vulnerabilities, monitors file integrity and alerts you when something changes.",
    features: [
      "Web application firewall rules you can tune per site",
      "Scheduled vulnerability scans with prioritised findings",
      "File-integrity monitoring with change alerts",
      "Bot and brute-force login protection",
      "Security reports you can export for clients or auditors",
    ],
    images: ["/products/siteguard.svg"],
    version: "1.0.0",
    versions: [{ version: "1.0.0", releaseNotes: "Initial release." }],
    supportedOS: ["web", "linux"],
    prices: [{ currency: "USD", amount: 7900 }],
    durationOptions: opts([[1, 1000], [3, 2500], [6, 4500], [12, 7900], [24, 14900]]),
    defaultCurrency: "USD",
    licenseDurationDays: 365,
    activationLimit: 3,
    deliveryType: "saas",
    status: "active",
    sortOrder: 1,
  },
  {
    name: "Cyantra MalwareX",
    slug: "malwarex",
    skuCode: "MALW",
    tagline: "Malware detection and removal",
    description:
      "MalwareX scans your devices for malware, quarantines what it finds and helps you remove it safely. Scans can run on demand or on a schedule, and every detection includes a plain-language explanation.",
    features: [
      "On-demand and scheduled full-system scans",
      "Signature and behaviour-based detection",
      "Quarantine with one-click restore or removal",
      "Detailed scan history for each device",
      "Low-impact scanning that runs in the background",
    ],
    images: ["/products/malwarex.svg"],
    version: "1.0.0",
    versions: [{ version: "1.0.0", releaseNotes: "Initial release." }],
    supportedOS: ["windows", "macos", "linux"],
    prices: [{ currency: "USD", amount: 4900 }],
    durationOptions: opts([[1, 700], [3, 1800], [6, 3000], [12, 4900], [24, 8900]]),
    defaultCurrency: "USD",
    licenseDurationDays: 365,
    activationLimit: 2,
    deliveryType: "download",
    status: "active",
    sortOrder: 2,
  },
];

/** DEMO products for testing the buy -> pay -> licence -> download flow. Cheap prices; delete or archive them in Admin before going live. */
const dummy = (n: number, name: string, tagline: string, os: string[], rows: [number, number][]) => ({
  name,
  slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""), // names start with "Demo", so slugs are demo-vaultlock, demo-netshield ...
  skuCode: `DM0${n}`,
  tagline,
  description: `${name} is a demo product used to test the full purchase flow: choose a subscription length, pay (test payment or Stripe), receive a licence code and download the file. The download is a small sample ZIP, not real software.`,
  features: ["Choose 1, 3, 6, 12 or 24 months", "Licence code shown after verified payment", "Secure, temporary download link", "Receipt and licence email"],
  images: [n % 2 ? "/products/malwarex.svg" : "/products/siteguard.svg"],
  version: "1.0.0",
  versions: [{ version: "1.0.0", releaseNotes: "Demo build." }],
  supportedOS: os,
  prices: [{ currency: "USD", amount: rows[3][1] }],
  durationOptions: opts(rows),
  defaultCurrency: "USD",
  licenseDurationDays: 365,
  activationLimit: 2,
  deliveryType: "download" as const,
  status: "active" as const,
  sortOrder: 10 + n,
});
const demoProducts = [
  dummy(1, "Demo VaultLock", "Encrypted file vault (demo)", ["windows", "macos"], [[1, 100], [3, 250], [6, 450], [12, 800], [24, 1500]]),
  dummy(2, "Demo NetShield", "Network monitor (demo)", ["windows", "linux"], [[1, 200], [3, 500], [6, 900], [12, 1600], [24, 3000]]),
  dummy(3, "Demo PhishCatcher", "Phishing detector (demo)", ["windows", "macos", "linux"], [[1, 300], [3, 800], [6, 1400], [12, 2500], [24, 4500]]),
  dummy(4, "Demo PassKeeper", "Password manager (demo)", ["windows", "macos", "linux"], [[1, 150], [3, 400], [6, 700], [12, 1200], [24, 2200]]),
  dummy(5, "Demo BackupSafe", "Secure cloud backup (demo)", ["windows", "macos"], [[1, 500], [3, 1300], [6, 2400], [12, 4000], [24, 7500]]),
];
products.push(...demoProducts);

await connectDB();
for (const p of products) {
  // Upsert by slug so admin edits to price/description are not clobbered on re-seed.
  const res = await Product.updateOne({ slug: p.slug as string }, { $setOnInsert: p }, { upsert: true, runValidators: true });
  console.log(`${String(p.slug)}: ${res.upsertedCount ? "created" : "already exists (left unchanged)"}`);
}
await disconnectDB();
