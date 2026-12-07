import { License, Order, Product, User } from "../models/index.js";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { addDays } from "../utils/dates.js";
import { sendMail } from "./email.service.js";
import { expiredEmail, expiryReminderEmail } from "./email.templates.js";
import { sendReceiptOnce } from "./fulfillment.service.js";

/**
 * Housekeeping, safe to run on any schedule and from several instances at once (every write is a conditional update).
 * Access control does NOT depend on this job: licenses are judged by expiresAt on every request. This only keeps the
 * stored status tidy, sends the reminder/expired emails and retries failed receipts.
 */
export async function runMaintenance(now = new Date()) {
  const result = { expired: 0, reminders: 0, expiredNotices: 0, receiptsRetried: 0 };

  // 1. Flip lapsed licences to "expired".
  const lapsed = await License.updateMany({ status: { $in: ["active", "inactive"] }, expiresAt: { $lte: now } }, { status: "expired" });
  result.expired = lapsed.modifiedCount;

  // 2. Expiry reminders (once per term; cleared when an admin extends or the customer renews).
  const soon = await License.find({ status: "active", expiresAt: { $gt: now, $lte: addDays(now, env.EXPIRY_REMINDER_DAYS) }, reminderSentAt: null }).limit(100).populate("order", "orderNumber");
  for (const l of soon) {
    const claimed = await License.findOneAndUpdate({ _id: l._id, reminderSentAt: null }, { reminderSentAt: now });
    if (!claimed) continue;
    try {
      const [user, product] = await Promise.all([User.findById(l.user).select("name email"), Product.findById(l.product).select("name")]);
      if (!user || !product) continue;
      await sendMail(user.email, expiryReminderEmail({ customerName: user.name, productName: product.name, expiresAt: l.expiresAt, orderNumber: (l.order as unknown as { orderNumber: string }).orderNumber }), { devConsole: true, idempotencyKey: `remind-${l._id}-${l.renewalCount}` });
      result.reminders++;
    } catch (e) { await License.updateOne({ _id: l._id }, { $unset: { reminderSentAt: 1 } }); logger.error("reminder failed", { license: String(l._id), error: String(e) }); }
  }

  // 3. "Your licence has expired" notices.
  const expired = await License.find({ status: "expired", expiredNoticeSentAt: null, expiresAt: { $gt: addDays(now, -14) } }).limit(100);
  for (const l of expired) {
    const claimed = await License.findOneAndUpdate({ _id: l._id, expiredNoticeSentAt: null }, { expiredNoticeSentAt: now });
    if (!claimed) continue;
    try {
      const [user, product] = await Promise.all([User.findById(l.user).select("name email"), Product.findById(l.product).select("name")]);
      if (!user || !product) continue;
      await sendMail(user.email, expiredEmail({ customerName: user.name, productName: product.name, expiresAt: l.expiresAt }), { devConsole: true, idempotencyKey: `expired-${l._id}-${l.renewalCount}` });
      result.expiredNotices++;
    } catch (e) { await License.updateOne({ _id: l._id }, { $unset: { expiredNoticeSentAt: 1 } }); logger.error("expired notice failed", { license: String(l._id), error: String(e) }); }
  }

  // 4. Retry receipts that failed (provider outage, bad key) or were stuck "sending" after a crash.
  const stuck = await Order.find({ status: "paid", fulfilledAt: { $ne: null }, "receiptEmail.attempts": { $lt: 10 }, $or: [{ "receiptEmail.status": "failed" }, { "receiptEmail.status": "pending" }, { "receiptEmail.status": "sending", "receiptEmail.lockedUntil": { $lt: now } }] }).select("_id").limit(25).lean();
  for (const o of stuck) if ((await sendReceiptOnce(String(o._id))) === "sent") result.receiptsRetried++;

  return result;
}

export function startJobs(): () => void {
  if (env.JOBS_ENABLED !== "true") return () => {};
  const tick = () => runMaintenance().then((r) => logger.info("maintenance", r)).catch((e) => logger.error("maintenance failed", { error: String(e) }));
  const first = setTimeout(tick, 15_000);
  const timer = setInterval(tick, 10 * 60 * 1000);
  return () => { clearTimeout(first); clearInterval(timer); };
}
