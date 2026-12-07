type Level = "debug" | "info" | "warn" | "error";
const redact = /(password|token|secret|authorization|cookie|key)/i;

function clean(meta: unknown): unknown {
  if (!meta || typeof meta !== "object") return meta;
  return Object.fromEntries(
    Object.entries(meta as Record<string, unknown>).map(([k, v]) => [k, redact.test(k) ? "[redacted]" : v]),
  );
}

function log(level: Level, msg: string, meta?: unknown) {
  if (process.env.NODE_ENV === "test") return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...(meta ? { meta: clean(meta) } : {}) });
  (level === "error" ? console.error : console.log)(line);
}

export const logger = {
  debug: (m: string, x?: unknown) => log("debug", m, x),
  info: (m: string, x?: unknown) => log("info", m, x),
  warn: (m: string, x?: unknown) => log("warn", m, x),
  error: (m: string, x?: unknown) => log("error", m, x),
};
