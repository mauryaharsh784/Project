import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import type { FieldError } from "./types";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "/api",
  withCredentials: true, // HTTP-only auth cookies
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

// Silent session refresh: on a 401 from a non-auth endpoint, try /auth/refresh once and replay the request.
let refreshing: Promise<unknown> | null = null;
api.interceptors.response.use(undefined, async (error) => {
  const cfg = error?.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined;
  const url = cfg?.url ?? "";
  if (error?.response?.status === 401 && cfg && !cfg._retried && !url.startsWith("/auth/")) {
    cfg._retried = true;
    refreshing ??= api.post("/auth/refresh").finally(() => { refreshing = null; });
    try { await refreshing; return api(cfg); } catch { /* fall through to the original 401 */ }
  }
  return Promise.reject(error);
});

export interface ApiFailure { status: number; message: string; fields: Record<string, string>; network: boolean }

/** Normalises any thrown value into something the UI can show. */
export function toApiFailure(err: unknown): ApiFailure {
  if (err instanceof AxiosError) {
    if (!err.response) return { status: 0, network: true, fields: {}, message: "We couldn't reach the server. Check your connection and try again." };
    const body = err.response.data as { error?: { message?: string; details?: FieldError[] } } | undefined;
    const fields: Record<string, string> = {};
    for (const d of body?.error?.details ?? []) if (d.field && !fields[d.field]) fields[d.field] = d.message;
    return { status: err.response.status, network: false, fields, message: body?.error?.message ?? "Something went wrong. Please try again." };
  }
  return { status: 0, network: false, fields: {}, message: "Something went wrong. Please try again." };
}

/** Turns a server-relative path such as "/api/downloads/abc" into a URL for the configured API origin (works when the API is on another host). */
export function apiUrl(path: string): string {
  const base = String(api.defaults.baseURL ?? "/api");
  return /^https?:/.test(base) ? base.replace(/\/$/, "") + path.replace(/^\/api/, "") : path;
}
