import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "../utils/logger.js";

/**
 * Global Mongoose settings (exported so tests can apply the exact same ones).
 *
 * sanitizeFilter is deliberately OFF: when on, Mongoose rewrites EVERY `{ field: { $gt: x } }` into `{ $eq: { $gt: x } }`,
 * which breaks all of our own trusted range/set queries ($gt, $lte, $in, $ne ...) with a CastError. The protection it offers
 * (operators smuggled in through user input) is provided at the boundary instead: every request body/query/param passes
 * through a zod schema that only accepts primitive strings/numbers/booleans, so an object like {"$ne": ""} is rejected with 400
 * before it can reach a filter. Do not feed raw req.* values into filters without a validator.
 */
export function configureMongoose(): void {
  mongoose.set("strictQuery", true);
  mongoose.set("sanitizeFilter", false);
}

export async function connectDB(): Promise<void> {
  configureMongoose();
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  logger.info("MongoDB connected");
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
