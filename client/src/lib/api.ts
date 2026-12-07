
import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import type { FieldError } from "./types";

// Production API URL
const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  "https://project-tauy.onrender.com/api";

export const api = axios.create({
  baseURL: API_BASE_URL.replace(/\/$/, ""),
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Silent session refresh
let refreshing: Promise<unknown> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const cfg = error?.config as
      | (AxiosRequestConfig & { _retried?: boolean })
      | undefined;

    const url = cfg?.url ?? "";

    if (
      error?.response?.status === 401 &&
      cfg &&
      !cfg._retried &&
      !url.startsWith("/auth/")
    ) {
      cfg._retried = true;

      refreshing ??= api
        .post("/auth/refresh")
        .finally(() => {
          refreshing = null;
        });

      try {
        await refreshing;
        return api(cfg);
      } catch {
        // Return original error if refresh fails
      }
    }

    return Promise.reject(error);
  }
);

export interface ApiFailure {
  status: number;
  message: string;
  fields: Record<string, string>;
  network: boolean;
}

/** Normalises API errors for the UI. */
export function toApiFailure(err: unknown): ApiFailure {
  if (err instanceof AxiosError) {
    if (!err.response) {
      return {
        status: 0,
        network: true,
        fields: {},
        message:
          "We couldn't reach the server. Check your connection and try again.",
      };
    }

    const body = err.response.data as
      | {
          error?: {
            message?: string;
            details?: FieldError[];
          };
        }
      | undefined;

    const fields: Record<string, string> = {};

    for (const detail of body?.error?.details ?? []) {
      if (detail.field && !fields[detail.field]) {
        fields[detail.field] = detail.message;
      }
    }

    return {
      status: err.response.status,
      network: false,
      fields,
      message:
        body?.error?.message ??
        "Something went wrong. Please try again.",
    };
  }

  return {
    status: 0,
    network: false,
    fields: {},
    message: "Something went wrong. Please try again.",
  };
}

/** Converts API-relative paths into absolute backend URLs. */
export function apiUrl(path: string): string {
  const base = API_BASE_URL.replace(/\/$/, "");
  const cleanPath = path.replace(/^\/+/, "");

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  // Avoid duplicate /api prefix
  const endpoint = cleanPath.startsWith("api/")
    ? cleanPath.slice(4)
    : cleanPath;

  return `${base}/${endpoint}`;
}
