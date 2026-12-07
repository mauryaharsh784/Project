import { useCallback, useEffect, useState } from "react";
import { api, toApiFailure } from "@/lib/api";
import type { Product } from "@/lib/types";
import { sampleCatalog } from "@/data/sampleCatalog";

export type LoadState = "loading" | "ready" | "error";

interface Result<T> { data: T; state: LoadState; error: string; usingSample: boolean; reload: () => void }

/** Dev-only graceful degradation: when the API is down in `vite dev`, show the bundled sample catalogue and say so. */
const canFallback = (network: boolean, status: number) => import.meta.env.DEV && (network || status >= 500);

export function useProducts(): Result<Product[]> {
  const [data, setData] = useState<Product[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [usingSample, setUsingSample] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setState("loading");
    api.get<{ products: Product[] }>("/products", { signal: ctrl.signal })
      .then((r) => { setData(r.data.products); setUsingSample(false); setState("ready"); })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        const f = toApiFailure(e);
        if (canFallback(f.network, f.status)) { setData(sampleCatalog); setUsingSample(true); setState("ready"); return; }
        setError(f.message); setState("error");
      });
    return () => ctrl.abort();
  }, [tick]);

  return { data, state, error, usingSample, reload: useCallback(() => setTick((t) => t + 1), []) };
}

export function useProduct(slug: string | undefined): Result<Product | null> & { notFound: boolean } {
  const [data, setData] = useState<Product | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [usingSample, setUsingSample] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!slug) return;
    const ctrl = new AbortController();
    setState("loading"); setNotFound(false);
    api.get<{ product: Product }>(`/products/${encodeURIComponent(slug)}`, { signal: ctrl.signal })
      .then((r) => { setData(r.data.product); setUsingSample(false); setState("ready"); })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        const f = toApiFailure(e);
        if (f.status === 404) { setNotFound(true); setState("ready"); return; }
        if (canFallback(f.network, f.status)) {
          const hit = sampleCatalog.find((p) => p.slug === slug) ?? null;
          setData(hit); setNotFound(!hit); setUsingSample(true); setState("ready"); return;
        }
        setError(f.message); setState("error");
      });
    return () => ctrl.abort();
  }, [slug, tick]);

  return { data, state, error, usingSample, notFound, reload: useCallback(() => setTick((t) => t + 1), []) };
}
