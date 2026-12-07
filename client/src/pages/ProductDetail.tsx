import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, PlayCircle } from "lucide-react";
import { useProduct } from "@/hooks/useProducts";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useBuyNow } from "@/components/products/ProductCard";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { OS_LABEL, displayTerm, formatMoney, termsOf } from "@/lib/format";
import type { Product } from "@/lib/types";

function Detail({ product }: { product: Product }) {
  const { buy, busy } = useBuyNow(product);
  const term = displayTerm(product);
  const terms = termsOf(product);
  const specs: [string, string][] = [
    ["Version", product.version],
    ["Supported systems", product.supportedOS.map((o) => OS_LABEL[o]).join(", ")],
    ["Subscription lengths", terms.map((t) => (t.months % 12 === 0 ? `${t.months / 12}y` : `${t.months}m`)).join(" · ")],
    ["Devices per licence", String(product.activationLimit)],
    ["Delivery", product.deliveryType === "saas" ? "Hosted app, unlocked on activation" : "Secure download after activation"],
  ];
  return (
    <div className="grid gap-10 lg:grid-cols-[1.2fr_.8fr]">
      <div>
        <div className="glass overflow-hidden"><img src={product.images[0] ?? "/products/siteguard.svg"} alt={`${product.name} illustration`} className="w-full" /></div>
        <h2 className="mt-10 text-2xl font-semibold">About {product.name}</h2>
        <p className="mt-4 leading-relaxed text-ink-muted">{product.description}</p>
        <h2 className="mt-10 text-2xl font-semibold">Features</h2>
        <ul className="mt-4 space-y-3">
          {product.features.map((f) => <li key={f} className="flex gap-3 text-ink-muted"><Check className="mt-0.5 h-5 w-5 shrink-0 text-cyan-glow" aria-hidden />{f}</li>)}
        </ul>
      </div>
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="glass p-7">
          <p className="font-display text-4xl font-semibold">{formatMoney(term.amount, term.currency)}</p>
          <p className="mt-1 text-sm text-ink-faint">{term.label} for {product.activationLimit} device{product.activationLimit > 1 ? "s" : ""}{terms.length > 1 ? " · choose your length at checkout" : ""}</p>
          <Button className="mt-6 w-full" size="lg" onClick={buy} loading={busy}>Buy now</Button>
          {product.demoUrl
            ? <Button variant="secondary" className="mt-3 w-full" onClick={() => window.open(product.demoUrl, "_blank", "noopener,noreferrer")}><PlayCircle className="h-5 w-5" aria-hidden />Watch the demo</Button>
            : <Button to={`/contact?topic=demo&product=${product.slug}`} variant="secondary" className="mt-3 w-full">Request a demo</Button>}
          <dl className="mt-8 divide-y divide-white/10 text-sm">
            {specs.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-ink-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
          </dl>
        </div>
      </aside>
    </div>
  );
}

export default function ProductDetail() {
  const { slug } = useParams();
  const { data, state, error, notFound, reload, usingSample } = useProduct(slug);
  useDocumentTitle(data?.name);

  return (
    <div className="container-page pb-8 pt-10 sm:pt-14">
      <Link to="/products" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-cyan-glow"><ArrowLeft className="h-4 w-4" aria-hidden />All products</Link>
      {state === "loading" ? (
        <div className="mt-8 space-y-4" role="status" aria-label="Loading product"><Skeleton className="h-12 w-2/3" /><Skeleton className="h-5 w-1/2" /><Skeleton className="mt-6 aspect-[16/7] w-full" /></div>
      ) : state === "error" ? <div className="mt-10"><ErrorState message={error} onRetry={reload} /></div>
      : notFound || !data ? <div className="mt-10"><EmptyState title="We couldn't find that product" body="It may have been retired or the link may be wrong." action={<Button to="/products">Browse products</Button>} /></div>
      : (
        <>
          <header className="mt-8 mb-10">
            <div className="flex flex-wrap items-center gap-3"><h1 className="text-4xl font-semibold sm:text-5xl">{data.name}</h1><Badge tone="cyan">v{data.version}</Badge></div>
            {data.tagline && <p className="mt-3 text-lg text-ink-muted">{data.tagline}</p>}
            {usingSample && <p className="mt-4 rounded-lg border border-cyan-glow/30 bg-cyan-glow/5 px-4 py-2 text-sm text-cyan-glow">The API isn't reachable, so you're seeing the bundled sample catalogue (development only).</p>}
          </header>
          <Detail product={data} />
        </>
      )}
    </div>
  );
}
