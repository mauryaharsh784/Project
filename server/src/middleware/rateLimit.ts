import rateLimit from "express-rate-limit";

const json = (message: string) => ({ error: { message } });

/** Applied to every /api request. */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: json("Too many requests. Please slow down and try again shortly."),
});

/** Public forms (contact, newsletter): strict to deter spam. */
export const formLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: json("Too many submissions from this network. Please try again in an hour."),
});

/** Reserved for login, register, password reset (Phase 3) and activation attempts (Phase 7). */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: json("Too many attempts. Please wait 15 minutes before trying again."),
});
