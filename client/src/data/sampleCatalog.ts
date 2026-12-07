import type { Product } from "@/lib/types";

/**
 * Development-only fallback shown when the API is unreachable (for example, MongoDB isn't running yet).
 * Mirrors server/scripts/seed-products.ts. Never used in production builds and never used for pricing at checkout.
 */
export const sampleCatalog: Product[] = [
  {
    _id: "sample-siteguard", name: "Cyantra SiteGuard", slug: "siteguard", skuCode: "SITE",
    tagline: "Website security and protection",
    description: "SiteGuard watches your website for attacks and weaknesses and blocks malicious traffic before it reaches your application. It scans for known vulnerabilities, monitors file integrity and alerts you when something changes.",
    features: ["Web application firewall rules you can tune per site", "Scheduled vulnerability scans with prioritised findings", "File-integrity monitoring with change alerts", "Bot and brute-force login protection", "Security reports you can export for clients or auditors"],
    images: ["/products/siteguard.svg"], version: "1.0.0", supportedOS: ["web", "linux"],
    prices: [{ currency: "USD", amount: 7900 }], defaultCurrency: "USD", licenseDurationDays: 365, activationLimit: 3, deliveryType: "saas",
    terms: [[1, 1000], [3, 2500], [6, 4500], [12, 7900], [24, 14900]].map(([months, amount]) => ({ months, label: months === 1 ? "1 month" : months === 12 ? "12 months (1 year)" : months === 24 ? "24 months (2 years)" : `${months} months`, amount, currency: "USD", custom: false })),
  },
  {
    _id: "sample-malwarex", name: "Cyantra MalwareX", slug: "malwarex", skuCode: "MALW",
    tagline: "Malware detection and removal",
    description: "MalwareX scans your devices for malware, quarantines what it finds and helps you remove it safely. Scans can run on demand or on a schedule, and every detection includes a plain-language explanation.",
    features: ["On-demand and scheduled full-system scans", "Signature and behaviour-based detection", "Quarantine with one-click restore or removal", "Detailed scan history for each device", "Low-impact scanning that runs in the background"],
    images: ["/products/malwarex.svg"], version: "1.0.0", supportedOS: ["windows", "macos", "linux"],
    prices: [{ currency: "USD", amount: 4900 }], defaultCurrency: "USD", licenseDurationDays: 365, activationLimit: 2, deliveryType: "download",
    terms: [[1, 700], [3, 1800], [6, 3000], [12, 4900], [24, 8900]].map(([months, amount]) => ({ months, label: months === 1 ? "1 month" : months === 12 ? "12 months (1 year)" : months === 24 ? "24 months (2 years)" : `${months} months`, amount, currency: "USD", custom: false })),
  },
];
