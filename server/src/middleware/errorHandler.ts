import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { logger } from "../utils/logger.js";
import { isProd } from "../config/env.js";

export const notFound: RequestHandler = (req, _res, next) => next(ApiError.notFound(`Route not found: ${req.method} ${req.path}`));

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let status = 500;
  let message = "Something went wrong on our side. Please try again.";
  let details: unknown;

  if (err instanceof ZodError) {
    status = 400;
    message = "Please check the highlighted fields.";
    details = err.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
  } else if (err instanceof ApiError) {
    status = err.status;
    message = err.message;
    details = err.details;
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    message = "Validation failed.";
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = "Invalid identifier.";
  } else if (err?.code === 11000) {
    status = 409;
    message = "That record already exists.";
  } else if (err?.message === "Origin not allowed by CORS") {
    status = 403;
    message = "Origin not allowed.";
  } else if (err?.type === "entity.parse.failed") {
    status = 400;
    message = "Malformed JSON body.";
  } else if (err?.type === "entity.too.large") {
    status = 413;
    message = "Request body too large.";
  }

  if (status >= 500) logger.error("Unhandled error", { path: req.path, method: req.method, error: err?.stack ?? String(err) });

  res.status(status).json({ error: { message, ...(details ? { details } : {}), ...(!isProd && status >= 500 ? { stack: err?.stack } : {}) } });
};
