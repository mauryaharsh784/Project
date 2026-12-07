import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, Lock, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { api, toApiFailure } from "@/lib/api";
import { addMonthsUTC, formatDate, formatMoney, monthsLabel, termsOf } from "@/lib/format";
import type { Product, Term } from "@/lib/types";
import { cn } from "@/lib/cn";

const CUSTOM = "custom";

export function PurchaseDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const terms = useMemo(() => termsOf(product), [product]);
  const monthly = terms.find((t) => t.months === 1)?.amount;
  const [choice, setChoice] = useState<string>(String((terms.find((t) => t.months === 12) ?? terms[0]).months));
  const [customMonths, setCustomMonths] = useState(product.custom ? String(Math.max(product.custom.minMonths, 12)) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [busy, onClose]);

  const selected: Term | null = useMemo(() => {
    if (choice === CUSTOM && product.custom) {
      const m = Number(customMonths);
      if (!Number.isInteger(m) || m < product.custom.minMonths || m > product.custom.maxMonths) return null;
      return { months: m, label: monthsLabel(m), amount: product.custom.pricePerMonth * m, currency: product.custom.currency, custom: true };
    }
    return terms.find((t) => String(t.months) === choice) ?? null;
  }, [choice, customMonths, terms, product.custom]);

  const start = useMemo(() => new Date(), []);
  const expires = selected ? addMonthsUTC(start, selected.months) : null;
  const customError = choice === CUSTOM && !selected && product.custom ? `Enter a whole number of months from ${product.custom.minMonths} to ${product.custom.maxMonths}.` : "";

  async function pay() {
    if (!selected) return;
    setBusy(true); setError("");
    try {
      const r = await api.post<{ url: string; mode?: string }>("/checkout", { product: product.slug, months: selected.months });
      window.location.assign(r.data.url); // Stripe-hosted checkout; the browser comes back to /checkout/success
    } catch (e) { setError(toApiFailure(e).message); setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-[80] grid place-items-end bg-abyss/80 p-0 backdrop-blur-sm sm:place-items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="buy-title" className="glass max-h-[100dvh] w-full max-w-2xl overflow-y-auto rounded-b-none bg-navy-800/95 p-6 sm:max-h-[92vh] sm:rounded-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="buy-title" className="text-2xl font-semibold">Choose your subscription</h2>
            <p className="mt-1 text-sm text-ink-muted">{product.name} · you only pay for the length you pick.</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} disabled={busy} aria-label="Close" className="rounded-lg p-2 text-ink-muted hover:bg-white/[0.08] hover:text-ink"><X className="h-5 w-5" /></button>
        </div>

        <div role="radiogroup" aria-label="Subscription duration" className="mt-6 grid gap-3 sm:grid-cols-2">
          {terms.map((t) => {
            const save = monthly && t.months > 1 ? Math.round((1 - t.amount / (monthly * t.months)) * 100) : 0;
            const on = choice === String(t.months);
            return (
              <button key={t.months} type="button" role="radio" aria-checked={on} onClick={() => setChoice(String(t.months))}
                className={cn("flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition", on ? "border-cyan-glow bg-cyan-glow/10 shadow-glow" : "border-white/10 bg-white/[0.03] hover:border-white/25")}>
                <span><span className="block font-medium">{t.label}</span>{save > 0 && <span className="text-xs text-ok">Save {save}%</span>}</span>
                <span className="font-display text-lg font-semibold">{formatMoney(t.amount, t.currency)}</span>
              </button>
            );
          })}
          {product.custom && (
            <button type="button" role="radio" aria-checked={choice === CUSTOM} onClick={() => setChoice(CUSTOM)}
              className={cn("flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition", choice === CUSTOM ? "border-cyan-glow bg-cyan-glow/10 shadow-glow" : "border-white/10 bg-white/[0.03] hover:border-white/25")}>
              <span><span className="block font-medium">Custom length</span><span className="text-xs text-ink-faint">{formatMoney(product.custom.pricePerMonth, product.custom.currency)} per month</span></span>
            </button>
          )}
        </div>
        {choice === CUSTOM && product.custom && (
          <div className="mt-4 max-w-xs"><Input label="Number of months" type="number" inputMode="numeric" min={product.custom.minMonths} max={product.custom.maxMonths} step={1} value={customMonths} onChange={(e) => setCustomMonths(e.target.value)} error={customError} hint={`${product.custom.minMonths}–${product.custom.maxMonths} months`} /></div>
        )}

        <section aria-label="Purchase summary" className="mt-6 rounded-xl border border-white/10 bg-abyss/50 p-5">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">Purchase summary</h3>
          <dl className="mt-3 divide-y divide-white/10 text-sm">
            {([
              ["Product", product.name],
              ["Subscription", selected?.label ?? "—"],
              ["Starts", selected ? `${formatDate(start)} (on payment)` : "—"],
              ["Expires", expires ? formatDate(expires) : "—"],
            ] as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-ink-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
            <div className="flex items-baseline justify-between gap-4 pt-3"><dt className="font-medium">Total payable</dt><dd className="font-display text-2xl font-semibold text-cyan-glow">{selected ? formatMoney(selected.amount, selected.currency) : "—"}</dd></div>
          </dl>
          <p className="mt-3 flex gap-2 text-xs text-ink-faint"><CalendarClock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Your exact start and expiry dates are fixed by our server once the payment is verified.</p>
        </section>

        {error && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
        <Button size="lg" className="mt-6 w-full" onClick={pay} loading={busy} disabled={!selected}><Lock className="h-4 w-4" aria-hidden />{selected ? `Pay ${formatMoney(selected.amount, selected.currency)} securely` : "Choose a duration"}</Button>
        <p className="mt-3 flex items-center justify-center gap-2 text-xs text-ink-faint"><ShieldCheck className="h-4 w-4" aria-hidden />Payment is handled by Stripe. We never see your card details.</p>
      </div>
    </div>
  );
}
