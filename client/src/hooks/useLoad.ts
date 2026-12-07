import { useCallback, useEffect, useState, type DependencyList } from "react";
import { toApiFailure } from "@/lib/api";

/** Minimal data loader: runs `fn` on mount and whenever deps change; `reload()` re-runs it. */
export function useLoad<T>(fn: () => Promise<T>, deps: DependencyList = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true); setError("");
    fn().then((d) => { if (live) setData(d); }).catch((e) => { if (live) setError(toApiFailure(e).message); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, loading, error, reload: useCallback(() => setTick((t) => t + 1), []), setData };
}
