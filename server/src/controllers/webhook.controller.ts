import type { Request, Response } from "express";
import { logger } from "../utils/logger.js";
import { getProvider, ProviderNotConfiguredError, WebhookSignatureError, type ProviderName } from "../services/payments/index.js";
import { handlePaymentEvent } from "../services/fulfillment.service.js";

export function webhookHandler(name: ProviderName) {
  return async (req: Request, res: Response) => {
    let event;
    try {
      event = getProvider(name).parseWebhook(req.body as Buffer, req.get("stripe-signature"));
    } catch (e) {
      if (e instanceof WebhookSignatureError) { logger.warn("webhook signature rejected", { provider: name }); return void res.status(400).json({ error: { message: "Invalid signature" } }); }
      if (e instanceof ProviderNotConfiguredError) return void res.status(503).json({ error: { message: "Webhook not configured" } });
      throw e;
    }
    // Errors from here are real processing failures: respond 5xx so the provider retries (all steps are idempotent).
    const result = await handlePaymentEvent(event, name);
    res.json({ received: true, ...result });
  };
}
