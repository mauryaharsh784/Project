
import nodemailer, { type Transporter } from "nodemailer";
import { env, isProd } from "../config/env.js";
import { logger } from "../utils/logger.js";
import type { Mail } from "./email.templates.js";

let transporter: Transporter | null = null;

export const emailConfigured = () =>
  Boolean(env.SMTP_USER && env.SMTP_PASS);

const getTransporter = (): Transporter => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === "true",
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
  }

  return transporter;
};

export class EmailNotConfiguredError extends Error {
  constructor() {
    super("Email delivery is not configured. Set SMTP_USER and SMTP_PASS.");
    this.name = "EmailNotConfiguredError";
  }
}

export async function sendMail(
  to: string,
  mail: Mail,
  opts: {
    idempotencyKey?: string;
    devConsole?: boolean;
  } = {},
): Promise<{ id: string }> {
  if (!emailConfigured()) {
    if (!isProd && opts.devConsole) {
      logger.info("DEV EMAIL - SMTP not configured", {
        to,
        subject: mail.subject,
      });

      console.log(`DEV EMAIL TO: ${to}\n${mail.text}`);
      return { id: "dev-console" };
    }

    throw new EmailNotConfiguredError();
  }

  try {
    const info = await getTransporter().sendMail({
      from: env.EMAIL_FROM || env.SMTP_USER,
      to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });

    logger.info("SMTP DELIVERY RESPONSE", {
      to,
      subject: mail.subject,
      messageId: info.messageId,
      response: info.response,
      accepted: info.accepted,
      rejected: info.rejected,
      envelope: info.envelope,
    });

    if (info.rejected?.length || !info.accepted?.length) {
      throw new Error("SMTP did not accept the recipient.");
    }

    return {
      id: info.messageId || "smtp-sent",
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown SMTP error";

    logger.error("SMTP EMAIL FAILED", {
      to,
      subject: mail.subject,
      error: message,
    });

    throw new Error(`SMTP email error: ${message}`);
  }
}
