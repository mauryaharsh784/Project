import { env } from "../config/env.js";

export interface Mail { subject: string; html: string; text: string }

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmtDate = (d: Date | string) => new Date(d).toUTCString().replace(/ GMT$/, " UTC");
export const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(minor / 100);

/** Table-based, inline-styled layout so it renders in Outlook, Gmail and Apple Mail. All dynamic values are HTML-escaped. */
function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#050B1F;font-family:Segoe UI,Arial,sans-serif;color:#E8EFFF">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#050B1F;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#0B1735;border:1px solid #1c2c5e;border-radius:16px;overflow:hidden">
<tr><td style="padding:24px 32px;background:linear-gradient(135deg,#2F6BFF,#22D3EE)"><span style="font-size:22px;font-weight:700;color:#050B1F;letter-spacing:.5px">CYANTRA</span><span style="font-size:12px;color:#050B1F;margin-left:8px">Cyber Security Solutions</span></td></tr>
<tr><td style="padding:32px"><h1 style="margin:0 0 16px;font-size:22px;color:#E8EFFF">${esc(title)}</h1>${bodyHtml}</td></tr>
<tr><td style="padding:20px 32px;border-top:1px solid #1c2c5e;font-size:12px;color:#9FB0D6">Need help? Email <a href="mailto:${esc(env.SUPPORT_EMAIL)}" style="color:#22D3EE">${esc(env.SUPPORT_EMAIL)}</a> and quote your order number.<br>You received this because you have an account at Cyantra.</td></tr>
</table></td></tr></table></body></html>`;
}

const p = (t: string) => `<p style="margin:0 0 14px;line-height:1.6;color:#C9D6F5;font-size:15px">${t}</p>`;
const button = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${esc(href)}" style="background:#22D3EE;color:#050B1F;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px;display:inline-block">${esc(label)}</a></p>`;
const rows = (r: [string, string][]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;border-collapse:collapse">${r
    .map(([k, v]) => `<tr><td style="padding:9px 0;border-bottom:1px solid #1c2c5e;color:#9FB0D6;font-size:14px">${esc(k)}</td><td align="right" style="padding:9px 0;border-bottom:1px solid #1c2c5e;font-size:14px;color:#E8EFFF">${esc(v)}</td></tr>`)
    .join("")}</table>`;

export interface ReceiptData {
  customerName: string; orderNumber: string; productName: string; durationLabel: string; amount: number; currency: string;
  transactionId: string; purchasedAt: Date; expiresAt: Date; licenseKey: string; deliveryType: "saas" | "download";
}

export function receiptEmail(d: ReceiptData): Mail {
  const dash = `${env.CLIENT_URL}/account`;
  const rowsData: [string, string][] = [
    ["Order ID", d.orderNumber], ["Product", d.productName], ["Subscription", d.durationLabel],
    ["Amount paid", money(d.amount, d.currency)], ["Payment status", "Paid"], ["Transaction ID", d.transactionId],
    ["Purchase date", fmtDate(d.purchasedAt)], ["Expires", fmtDate(d.expiresAt)],
  ];
  const html = layout("Payment received — thank you", [
    p(`Hi ${esc(d.customerName)}, your payment was verified and your licence is ready.`),
    rows(rowsData),
    `<p style="margin:0 0 6px;font-size:13px;color:#9FB0D6">Your activation / security code</p>`,
    `<p style="margin:0 0 18px;padding:16px;background:#050B1F;border:1px dashed #22D3EE;border-radius:10px;font:600 20px Consolas,monospace;letter-spacing:1.5px;color:#22D3EE;text-align:center">${esc(d.licenseKey)}</p>`,
    p(d.deliveryType === "download" ? "Sign in to your dashboard to download the installer. Download links are private, temporary and tied to your account." : "Sign in to your dashboard to open your application."),
    button(dash, d.deliveryType === "download" ? "Open dashboard & download" : "Open dashboard"),
    p("Keep this email safe. Anyone with your code could try to use your licence."),
  ].join(""));
  const text = [`Payment received — thank you`, `Hi ${d.customerName}, your payment was verified and your licence is ready.`, "",
    ...rowsData.map(([k, v]) => `${k}: ${v}`), "", `Activation / security code: ${d.licenseKey}`, "", `Dashboard: ${dash}`, `Support: ${env.SUPPORT_EMAIL}`].join("\n");
  return { subject: `Your Cyantra receipt and licence — order ${d.orderNumber}`, html, text };
}

export function verifyEmail(name: string, url: string): Mail {
  return {
    subject: "Verify your Cyantra email address",
    html: layout("Confirm your email", p(`Hi ${esc(name)}, confirm your address to finish setting up your account.`) + button(url, "Verify email") + p("This link expires in 24 hours. If you didn't create an account you can ignore this message.")),
    text: `Hi ${name}, confirm your email: ${url}\nThis link expires in 24 hours.`,
  };
}

export function resetEmail(name: string, url: string): Mail {
  return {
    subject: "Reset your Cyantra password",
    html: layout("Reset your password", p(`Hi ${esc(name)}, we received a request to reset your password.`) + button(url, "Choose a new password") + p("This link expires in 1 hour. If you didn't ask for this, no action is needed and your password stays the same.")),
    text: `Hi ${name}, reset your password: ${url}\nThis link expires in 1 hour. If you didn't ask for this, ignore this message.`,
  };
}

export function expiryReminderEmail(d: { customerName: string; productName: string; expiresAt: Date; orderNumber: string }): Mail {
  const url = `${env.CLIENT_URL}/products`;
  return {
    subject: `Your ${d.productName} licence expires on ${fmtDate(d.expiresAt)}`,
    html: layout("Your licence is expiring soon", p(`Hi ${esc(d.customerName)}, your ${esc(d.productName)} licence (order ${esc(d.orderNumber)}) expires on <strong>${esc(fmtDate(d.expiresAt))}</strong>. After that date access and downloads stop.`) + button(url, "Renew your subscription")),
    text: `Hi ${d.customerName}, your ${d.productName} licence (order ${d.orderNumber}) expires on ${fmtDate(d.expiresAt)}. Renew: ${url}`,
  };
}

export function expiredEmail(d: { customerName: string; productName: string; expiresAt: Date }): Mail {
  const url = `${env.CLIENT_URL}/products`;
  return {
    subject: `Your ${d.productName} licence has expired`,
    html: layout("Your licence has expired", p(`Hi ${esc(d.customerName)}, your ${esc(d.productName)} licence expired on ${esc(fmtDate(d.expiresAt))}. Access and downloads are now disabled. You can renew at any time.`) + button(url, "Renew now")),
    text: `Hi ${d.customerName}, your ${d.productName} licence expired on ${fmtDate(d.expiresAt)}. Renew: ${url}`,
  };
}
