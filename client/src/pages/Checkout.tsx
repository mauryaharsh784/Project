import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { api, toApiFailure } from "@/lib/api";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import type { LicenseView } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { CopyButton, Pill } from "@/components/ui/Bits";
import { LicenseActions } from "@/components/account/LicenseActions";

interface OrderResponse {
  order: { orderNumber: string; status: string; total: number; currency: string; paidAt?: string; items: { productName: string; durationLabel?: string }[]; failureReason?: string; receiptEmailStatus?: string };
  payment: { transactionId: string; paidAt?: string } | null;
  license: LicenseView | null;
}

const POLL_MS = 2000, GIVE_UP_MS = 90_000;

/**
 * Landing page after Stripe. It never decides anything itself: it polls the API, which only reports "paid" and releases the
 * licence key after the signed webhook has been verified and the licence created on the server.
 */
export function CheckoutSuccess() {
  useDocumentTitle("Payment");
  const [params] = useSearchParams();
  const orderNumber = params.get("order") ?? "";
  const [data, setData] = useState<OrderResponse | null>(null);
  const [error, setError] = useState("");
  const [timedOut, setTimedOut] = useState(false);
  const started = useRef(Date.now());

  useEffect(() => {
    if (!orderNumber) return;
    let live = true; let timer: number;
    const tick = async () => {
      try {
        const r = await api.get<OrderResponse>(`/orders/${encodeURIComponent(orderNumber)}`);
        if (!live) return;
        setData(r.data); setError("");
        const settled = r.data.order.status !== "pending" && (r.data.order.status !== "paid" || r.data.license);
        if (settled) return;
        if (Date.now() - started.current > GIVE_UP_MS) { setTimedOut(true); return; }
      } catch (e) { if (!live) return; const f = toApiFailure(e); setError(f.message); if (f.status === 404 || f.status === 401) return; }
      timer = window.setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => { live = false; window.clearTimeout(timer); };
  }, [orderNumber]);

  const wrap = (children: React.ReactNode) => <div className="container-page grid place-items-center py-14 sm:py-20"><div className="glass w-full max-w-2xl p-7 sm:p-10">{children}</div></div>;

  if (!orderNumber || (error && !data)) return wrap(<><XCircle className="h-10 w-10 text-danger" aria-hidden /><h1 className="mt-4 text-2xl font-semibold">We couldn't find that order</h1><p className="mt-2 text-ink-muted">{error || "The link is missing an order number."}</p><Button to="/account" className="mt-6">Go to my account</Button></>);

  const o = data?.order;
  if (o && (o.status === "failed" || o.status === "cancelled")) return wrap(<><XCircle className="h-10 w-10 text-danger" aria-hidden /><h1 className="mt-4 text-2xl font-semibold">Payment not completed</h1><p className="mt-2 text-ink-muted">{o.failureReason ?? "No payment was taken."} Nothing has been activated.</p><Button to="/products" className="mt-6">Back to products</Button></>);

  if (!o || o.status !== "paid" || !data?.license) {
    return wrap(<div role="status" aria-live="polite"><Loader2 className="h-10 w-10 animate-spin text-cyan-glow" aria-hidden />
      <h1 className="mt-4 text-2xl font-semibold">{timedOut ? "Still confirming your payment" : "Confirming your payment…"}</h1>
      <p className="mt-2 text-ink-muted">{timedOut ? "Your bank can take a little longer. You don't need to pay again: as soon as the payment is verified we'll email your licence, and it will appear in your dashboard." : "We're waiting for the payment provider to confirm it. Please keep this page open. Your security code appears the moment it's verified."}</p>
      {timedOut && <Button to="/account" className="mt-6">Go to my dashboard</Button>}</div>);
  }

  const l = data.license;
  return wrap(<>
    <div className="flex items-center gap-3"><CheckCircle2 className="h-10 w-10 text-ok" aria-hidden /><div><h1 className="text-2xl font-semibold sm:text-3xl">Payment successful</h1><p className="text-sm text-ink-muted">Thank you. Your payment was verified.</p></div></div>
    <dl className="mt-7 divide-y divide-white/10 text-sm">
      {([
        ["Order ID", o.orderNumber], ["Product", o.items[0]?.productName], ["Subscription", o.items[0]?.durationLabel ?? `${l.durationMonths} months`],
        ["Amount paid", formatMoney(o.total, o.currency)], ["Transaction ID", data.payment?.transactionId ?? "—"],
        ["Purchase date", formatDateTime(data.payment?.paidAt ?? o.paidAt)], ["Expiration date", formatDate(l.expiresAt)],
      ] as [string, string | undefined][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-ink-muted">{k}</dt><dd className="break-all text-right font-medium">{v}</dd></div>)}
      <div className="flex justify-between gap-4 py-2.5"><dt className="text-ink-muted">Payment status</dt><dd><Pill tone="ok">Paid</Pill></dd></div>
    </dl>
    <div className="mt-7 rounded-xl border border-cyan-glow/40 bg-abyss/60 p-5">
      <p className="text-sm text-ink-muted">Your unique security / activation code</p>
      <p className="mt-2 break-all font-mono text-xl font-semibold tracking-wider text-cyan-glow" data-testid="license-key">{l.key}</p>
      <div className="mt-3"><CopyButton value={l.key ?? ""} label="Copy code" /></div>
    </div>
    <div className="mt-7 flex flex-wrap items-center gap-3"><LicenseActions license={l} size="lg" /><Button to="/account" variant="secondary" size="lg">Go to dashboard</Button></div>
    <p className="mt-5 text-xs text-ink-faint">{o.receiptEmailStatus === "sent" ? "A receipt with this code was emailed to you." : "We're emailing your receipt and code now. You can always find them in your dashboard."}</p>
  </>);
}

export function CheckoutCancelled() {
  useDocumentTitle("Checkout cancelled");
  return <div className="container-page grid place-items-center py-14 sm:py-20"><div className="glass w-full max-w-lg p-8 text-center"><XCircle className="mx-auto h-10 w-10 text-ink-faint" aria-hidden /><h1 className="mt-4 text-2xl font-semibold">Checkout cancelled</h1><p className="mt-2 text-ink-muted">No payment was taken and nothing was activated. You can pick up where you left off any time.</p><div className="mt-6 flex justify-center gap-3"><Button to="/products">Back to products</Button><Link to="/contact" className="inline-flex h-11 items-center px-3 text-sm text-cyan-glow hover:underline">Need help?</Link></div></div></div>;
}

/**
 * Demo payment page, used only when the server runs with PAYMENT_MODE=test. No card is taken and no money moves; the button
 * asks the server to mark this order paid, and the server then creates the licence exactly as it would after a Stripe payment.
 */
export function CheckoutTest() {
  useDocumentTitle("Test payment");
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const orderNumber = params.get("order") ?? "";
  const [order, setOrder] = useState<OrderResponse["order"] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!orderNumber) return;
    let live = true;
    api.get<OrderResponse>(`/orders/${encodeURIComponent(orderNumber)}`)
      .then((r) => { if (live) setOrder(r.data.order); })
      .catch((e) => { if (live) setError(toApiFailure(e).message); });
    return () => { live = false; };
  }, [orderNumber]);

  async function pay() {
    setBusy(true); setError("");
    try { await api.post("/checkout/test-pay", { orderNumber }); navigate(`/checkout/success?order=${encodeURIComponent(orderNumber)}`, { replace: true }); }
    catch (e) { setError(toApiFailure(e).message); setBusy(false); }
  }

  const wrap = (children: React.ReactNode) => <div className="container-page grid place-items-center py-14 sm:py-20"><div className="glass w-full max-w-lg p-7 sm:p-9">{children}</div></div>;
  if (!orderNumber || (error && !order)) return wrap(<><XCircle className="h-10 w-10 text-danger" aria-hidden /><h1 className="mt-4 text-2xl font-semibold">We couldn't find that order</h1><p className="mt-2 text-ink-muted">{error || "The link is missing an order number."}</p><Button to="/products" className="mt-6">Back to products</Button></>);
  if (!order) return wrap(<div role="status" aria-label="Loading order"><Loader2 className="h-8 w-8 animate-spin text-cyan-glow" aria-hidden /></div>);
  if (order.status !== "pending") return wrap(<><h1 className="text-2xl font-semibold">This order is already {order.status}</h1><Button to={order.status === "paid" ? `/checkout/success?order=${encodeURIComponent(orderNumber)}` : "/products"} className="mt-6">{order.status === "paid" ? "View your licence" : "Back to products"}</Button></>);

  return wrap(<>
    <p className="inline-block rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-300">TEST MODE · no real payment</p>
    <h1 className="mt-4 text-2xl font-semibold">Complete your test payment</h1>
    <p className="mt-2 text-sm text-ink-muted">This is a demo checkout. No card is needed and nothing is charged. Clicking pay creates your licence just like a real payment would.</p>
    <dl className="mt-6 divide-y divide-white/10 text-sm">
      {([["Order ID", order.orderNumber], ["Product", order.items[0]?.productName], ["Subscription", order.items[0]?.durationLabel ?? "—"]] as [string, string | undefined][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-ink-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
      <div className="flex items-baseline justify-between gap-4 pt-3"><dt className="font-medium">Total</dt><dd className="font-display text-2xl font-semibold text-cyan-glow">{formatMoney(order.total, order.currency)}</dd></div>
    </dl>
    {error && <p role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
    <Button size="lg" className="mt-6 w-full" onClick={pay} loading={busy}>Pay {formatMoney(order.total, order.currency)} (test)</Button>
    <Link to="/checkout/cancelled" className="mt-4 block text-center text-sm text-ink-muted hover:text-ink">Cancel</Link>
  </>);
}
