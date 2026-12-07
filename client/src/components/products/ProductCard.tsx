
import { Link } from "react-router-dom";
import { ArrowRight, MonitorSmartphone, Sparkles } from "lucide-react";
import type { Product } from "@/lib/types";
import { OS_LABEL, displayTerm, formatMoney, termsOf } from "@/lib/format";
import { usePurchase } from "@/context/PurchaseContext";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

/** Opens the duration picker + purchase summary. */
export function useBuyNow(product: Product) {
  const { open } = usePurchase();
  return { buy: () => open(product), busy: false };
}

export function ProductCard({ product }: { product: Product }) {
  const { buy, busy } = useBuyNow(product);
  const term = displayTerm(product);
  const many = termsOf(product).length > 1;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101729] shadow-lg shadow-black/20 transition-all duration-300 hover:-translate-y-2 hover:border-cyan-400/40 hover:shadow-[0_15px_45px_rgba(6,182,212,0.12)]">

      {/* Product Image */}
      <Link
        to={`/products/${product.slug}`}
        className="block"
        aria-label={`${product.name} details`}
      >
        <div className="relative flex h-56 w-full items-center justify-center overflow-hidden border-b border-white/5 bg-gradient-to-br from-[#202b42] via-[#172238] to-[#111827]">

          {/* Background Glow */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/10 blur-3xl transition-all duration-500 group-hover:bg-cyan-400/20" />

          {/* Decorative Grid */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)",
              backgroundSize: "30px 30px",
            }}
          />

          {/* Product Image */}
          <img
            src={product.images[0] || "/products/siteguard.svg"}
            alt={`${product.name} illustration`}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = "/products/siteguard.svg";
            }}
            className="relative z-10 h-full w-full object-contain p-5 drop-shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition-transform duration-500 ease-out group-hover:scale-110"
          />

          {/* Image Label */}
          <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[10px] font-medium text-white/60 backdrop-blur-md">
            <Sparkles className="h-3 w-3 text-cyan-400" />
            Digital Product
          </div>
        </div>
      </Link>

      {/* Product Content */}
      <div className="flex flex-1 flex-col p-5 sm:p-6">

        {/* Title and Version */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-xl font-bold tracking-tight text-white transition-colors group-hover:text-cyan-300">
              <Link to={`/products/${product.slug}`}>
                {product.name}
              </Link>
            </h3>

            {product.tagline && (
              <p className="mt-1.5 text-sm font-medium text-cyan-400">
                {product.tagline}
              </p>
            )}
          </div>

          <div className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-slate-300">
            v{product.version}
          </div>
        </div>

        {/* Description */}
        <p className="mt-4 line-clamp-3 text-sm leading-6 text-slate-400">
          {product.description}
        </p>

        {/* Features */}
        {product.features.length > 0 && (
          <ul className="mt-5 space-y-2.5 text-sm text-slate-300">
            {product.features.slice(0, 3).map((f) => (
              <li key={f} className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.6)]" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Supported Operating Systems */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <MonitorSmartphone className="h-4 w-4 text-slate-500" />

          {product.supportedOS.map((o) => (
            <Badge key={o}>{OS_LABEL[o]}</Badge>
          ))}
        </div>

        {/* Price and Buttons */}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-4 border-t border-white/10 pt-5 mt-6">

          {/* Price */}
          <div className="min-w-0">
            <p className="font-display text-3xl font-bold tracking-tight text-white">
              {formatMoney(term.amount, term.currency)}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              for {term.label}
              {many ? " · more lengths available" : ""}
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <Button
              to={`/products/${product.slug}`}
              variant="ghost"
              size="sm"
              aria-label={`View details for ${product.name}`}
            >
              Details
              <ArrowRight className="ml-1 h-4 w-4" aria-hidden />
            </Button>

            <Button
              size="sm"
              onClick={buy}
              loading={busy}
              className="bg-gradient-to-r from-blue-600 to-cyan-400 font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition-all duration-300 hover:from-blue-500 hover:to-cyan-300 hover:shadow-cyan-500/30"
            >
              Buy now
            </Button>
          </div>
        </div>

      </div>
    </article>
  );
}
