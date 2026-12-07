import type { Request, Response } from "express";
import { SupportTicket, Subscriber } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { humanId } from "../utils/crypto.js";
import { getPublicProduct, listPublicProducts } from "../services/product.service.js";

export async function listProducts(req: Request, res: Response) {
  const products = await listPublicProducts(req.query as Record<string, string | undefined>);
  res.json({ products });
}

export async function getProduct(req: Request, res: Response) {
  const product = await getPublicProduct(String(req.params.slug));
  if (!product) throw ApiError.notFound("Product not found");
  res.json({ product });
}

export async function submitContact(req: Request, res: Response) {
  const { website, ...data } = req.body;
  // Honeypot tripped: pretend success so bots learn nothing.
  if (website) return void res.status(201).json({ ok: true });
  const ticket = await SupportTicket.create({ ...data, ticketNumber: humanId("TKT"), ip: req.ip });
  res.status(201).json({ ok: true, ticketNumber: ticket.ticketNumber });
}

export async function subscribeNewsletter(req: Request, res: Response) {
  const { email, website } = req.body;
  if (website) return void res.status(201).json({ ok: true });
  // Idempotent: subscribing twice is not an error and does not reveal whether an address was already present.
  await Subscriber.updateOne({ email }, { $setOnInsert: { email, source: "website" }, $set: { status: "subscribed" } }, { upsert: true });
  res.status(201).json({ ok: true });
}
