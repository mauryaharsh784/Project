import { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, KeyRound, MailWarning, PackageOpen } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useLoad } from "@/hooks/useLoad";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { api, toApiFailure } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import type { LicenseView, OrderSummary } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { CopyButton, Pill, TableWrap, Td, Th, stateTone } from "@/components/ui/Bits";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { Skeleton } from "@/components/ui/Skeleton";
import { LicenseActions } from "@/components/account/LicenseActions";

const daysLeft = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));

function LicenseCard({ l }: { l: LicenseView }) {
  const { toast } = useToast();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  async function reveal() {
    setBusy(true);
    try { setKey((await api.post<{ key: string }>(`/licenses/${l.id}/reveal`, {})).data.key); } catch (e) { toast(toApiFailure(e).message, "error"); } finally { setBusy(false); }
  }
  return (
    <article className="glass flex flex-col gap-4 p-6">
      <div className="flex items-start justify-between gap-3">
        <div><h3 className="text-lg font-semibold">{l.product?.name ?? "Product"}</h3><p className="text-sm text-ink-muted">{l.durationMonths ? `${l.durationMonths}-month subscription` : "Subscription"} · order {l.order}</p></div>
        <Pill tone={stateTone(l.state)}>{l.state}</Pill>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-ink-faint">Started</dt><dd>{formatDate(l.startsAt ?? l.purchasedAt)}</dd></div>
        <div><dt className="text-ink-faint">{l.state === "expired" ? "Expired" : "Expires"}</dt><dd>{formatDate(l.expiresAt)}{l.state === "active" && <span className="text-ink-faint"> · {daysLeft(l.expiresAt)} days left</span>}</dd></div>
      </dl>
      <div>
        <p className="text-xs text-ink-faint">Activation / security code</p>
        {key ? (
          <div className="mt-1 flex flex-wrap items-center gap-2"><code className="rounded-lg border border-cyan-glow/40 bg-abyss px-3 py-2 font-mono text-sm tracking-wider text-cyan-glow">{key}</code><CopyButton value={key} label="Copy code" /></div>
        ) : (
          <div className="mt-1 flex flex-wrap items-center gap-2"><code className="font-mono text-sm text-ink-muted">{l.maskedKey}</code>{l.state !== "revoked" && <Button size="sm" variant="secondary" onClick={reveal} loading={busy}><Eye className="h-4 w-4" aria-hidden />Show code</Button>}</div>
        )}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-3"><LicenseActions license={l} /><span className="text-xs text-ink-faint">{l.activationCount}/{l.activationLimit} devices activated</span></div>
    </article>
  );
}

export default function Account() {
  useDocumentTitle("My account");
  const { user } = useAuth();
  const { toast } = useToast();
  const lic = useLoad(() => api.get<{ licenses: LicenseView[] }>("/licenses").then((r) => r.data.licenses));
  const ord = useLoad(() => api.get<{ orders: OrderSummary[] }>("/orders").then((r) => r.data.orders));
  const dl = useLoad(() => api.get<{ downloads: { _id: string; version: string; fileName?: string; createdAt: string; outcome: string; product?: { name: string } }[] }>("/downloads").then((r) => r.data.downloads));

  async function resend() {
    try { await api.post("/auth/resend-verification", {}); toast("Verification email sent. Check your inbox.", "success"); } catch (e) { toast(toApiFailure(e).message, "error"); }
  }

  return (
    <div className="container-page pb-16 pt-10 sm:pt-14">
      <header className="mb-8"><h1 className="text-3xl font-semibold sm:text-4xl">Hi, {user?.name.split(" ")[0]}</h1><p className="mt-2 text-ink-muted">Your licences, downloads and orders in one place.</p></header>
      {user && !user.emailVerified && (
        <div role="status" className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-200"><span className="flex items-center gap-2"><MailWarning className="h-5 w-5" aria-hidden />Please verify your email address so you receive receipts and renewal notices.</span><Button size="sm" variant="secondary" onClick={resend}>Resend email</Button></div>
      )}

      <section aria-labelledby="lic-h"><h2 id="lic-h" className="mb-4 flex items-center gap-2 text-xl font-semibold"><KeyRound className="h-5 w-5 text-cyan-glow" aria-hidden />My licences</h2>
        {lic.loading ? <Skeleton className="h-48 w-full" /> : lic.error ? <ErrorState message={lic.error} onRetry={lic.reload} />
          : !lic.data?.length ? <EmptyState icon={<PackageOpen className="h-6 w-6" aria-hidden />} title="No licences yet" body="After a payment is confirmed, your licence and download appear here automatically." action={<Button to="/products">Browse products</Button>} />
          : <div className="grid gap-6 md:grid-cols-2">{lic.data.map((l) => <LicenseCard key={l.id} l={l} />)}</div>}
      </section>

      <section aria-labelledby="ord-h" className="mt-14"><h2 id="ord-h" className="mb-4 text-xl font-semibold">Orders</h2>
        {ord.loading ? <Skeleton className="h-32 w-full" /> : ord.error ? <ErrorState message={ord.error} onRetry={ord.reload} /> : !ord.data?.length ? <p className="text-sm text-ink-muted">No orders yet.</p> : (
          <TableWrap><thead><tr><Th>Order</Th><Th>Product</Th><Th>Duration</Th><Th>Amount</Th><Th>Status</Th><Th>Date</Th></tr></thead>
            <tbody>{ord.data.map((o) => (
              <tr key={o.orderNumber}><Td><Link className="text-cyan-glow hover:underline" to={`/checkout/success?order=${o.orderNumber}`}>{o.orderNumber}</Link></Td><Td>{o.items[0]?.productName}</Td><Td>{o.items[0]?.durationLabel ?? "—"}</Td><Td>{formatMoney(o.total, o.currency)}</Td><Td><Pill tone={stateTone(o.status)}>{o.status}</Pill></Td><Td>{formatDate(o.paidAt ?? o.createdAt)}</Td></tr>
            ))}</tbody></TableWrap>)}
      </section>

      <section aria-labelledby="dl-h" className="mt-14"><h2 id="dl-h" className="mb-4 text-xl font-semibold">Download history</h2>
        {dl.loading ? <Skeleton className="h-20 w-full" /> : !dl.data?.length ? <p className="text-sm text-ink-muted">You haven't downloaded anything yet.</p> : (
          <TableWrap><thead><tr><Th>Product</Th><Th>Version</Th><Th>File</Th><Th>Result</Th><Th>When</Th></tr></thead>
            <tbody>{dl.data.map((d) => <tr key={d._id}><Td>{d.product?.name}</Td><Td>{d.version}</Td><Td>{d.fileName}</Td><Td><Pill tone={stateTone(d.outcome)}>{d.outcome}</Pill></Td><Td>{formatDate(d.createdAt)}</Td></tr>)}</tbody></TableWrap>)}
      </section>
    </div>
  );
}
