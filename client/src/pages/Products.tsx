import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { PageHeader } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { ProductGrid } from "@/components/products/ProductGrid";
import { useProducts } from "@/hooks/useProducts";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { OS_LABEL } from "@/lib/format";
import type { DeliveryType, OS, Product } from "@/lib/types";
import { cn } from "@/lib/cn";

export function filterProducts(list: Product[], q: string, os: OS | "all", delivery: DeliveryType | "all") {
  const needle = q.trim().toLowerCase();
  return list.filter((p) =>
    (os === "all" || p.supportedOS.includes(os)) &&
    (delivery === "all" || p.deliveryType === delivery) &&
    (!needle || [p.name, p.tagline ?? "", p.description].some((s) => s.toLowerCase().includes(needle))));
}

export default function Products() {
  useDocumentTitle("Products");
  const { data, state, error, reload, usingSample } = useProducts();
  const [q, setQ] = useState("");
  const [os, setOs] = useState<OS | "all">("all");
  const [delivery, setDelivery] = useState<DeliveryType | "all">("all");

  const osOptions = useMemo(() => Array.from(new Set(data.flatMap((p) => p.supportedOS))), [data]);
  const shown = useMemo(() => filterProducts(data, q, os, delivery), [data, q, os, delivery]);
  const filtered = q !== "" || os !== "all" || delivery !== "all";
  const clear = () => { setQ(""); setOs("all"); setDelivery("all"); };

  const chip = (active: boolean) => cn("rounded-full border px-3.5 py-1.5 text-sm transition-colors", active ? "border-cyan-glow/60 bg-cyan-glow/10 text-cyan-glow" : "border-white/10 text-ink-muted hover:text-ink");

  return (
    <>
      <PageHeader title="Cybersecurity products">Each product includes a licence for the number of devices shown, product updates for the licence period and email support.</PageHeader>
      <section className="container-page pb-8" aria-label="Filter products">
        <div className="glass flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <label htmlFor="product-search" className="sr-only">Search products</label>
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input id="product-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or feature"
              className="h-11 w-full rounded-xl border border-white/10 bg-navy-900/70 pl-10 pr-4 text-sm text-ink placeholder:text-ink-faint focus:border-cyan-glow/60 focus:outline-none focus:ring-2 focus:ring-cyan-glow/30" />
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Operating system">
            <button type="button" aria-pressed={os === "all"} className={chip(os === "all")} onClick={() => setOs("all")}>Any system</button>
            {osOptions.map((o) => <button key={o} type="button" aria-pressed={os === o} className={chip(os === o)} onClick={() => setOs(o)}>{OS_LABEL[o]}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Delivery">
            {([["all", "Any delivery"], ["saas", "Hosted app"], ["download", "Download"]] as const).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={delivery === v} className={chip(delivery === v)} onClick={() => setDelivery(v)}>{l}</button>
            ))}
          </div>
        </div>
      </section>
      <section className="container-page pb-8" aria-live="polite">
        {usingSample && <p className="mb-4 rounded-lg border border-cyan-glow/30 bg-cyan-glow/5 px-4 py-2 text-sm text-cyan-glow">The API isn't reachable, so you're seeing the bundled sample catalogue (development only).</p>}
        {state === "error" ? <ErrorState message={error} onRetry={reload} />
          : state === "ready" && data.length === 0 ? <EmptyState title="No products available yet" body="Products appear here once an administrator publishes them." />
          : state === "ready" && shown.length === 0 ? <EmptyState title="No products match your filters" body="Try a different search term or clear the filters." action={filtered ? <Button variant="secondary" onClick={clear}>Clear filters</Button> : undefined} />
          : <ProductGrid products={shown} loading={state === "loading"} />}
      </section>
    </>
  );
}
