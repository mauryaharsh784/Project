import { useState } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import { useLoad } from "@/hooks/useLoad";
import { useToast } from "@/context/ToastContext";
import { api, toApiFailure } from "@/lib/api";
import { formatDate, monthsLabel } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/States";
import { Pill } from "@/components/ui/Bits";
import { ProductForm } from "@/pages/admin/ProductForm";

interface Money { currency: string; amount: number }
interface VersionRow { version: string; fileName?: string; sizeBytes?: number; available: boolean; hasFile: boolean; releasedAt?: string }
interface AdminProduct {
  id: string; tagline?: string; description: string; features: string[]; image?: string; supportedOS: string[]; activationLimit: number;
  name: string; slug: string; skuCode: string; status: string; deliveryType: "saas" | "download"; defaultCurrency: string; version: string; accessUrl?: string; downloadEnabled: boolean;
  durationOptions: { months: number; label?: string; enabled: boolean; prices: Money[] }[];
  customDuration: { enabled: boolean; minMonths: number; maxMonths: number; pricePerMonth: Money[] };
  versions: VersionRow[];
}
interface Row { months: string; enabled: boolean; amount: string; others: Money[] }

const toMajor = (minor?: number) => (minor === undefined ? "" : (minor / 100).toFixed(2));
const toMinor = (v: string) => Math.round(Number(v) * 100);

function PricingEditor({ p, onSaved }: { p: AdminProduct; onSaved: (p: AdminProduct) => void }) {
  const { toast } = useToast();
  const cur = p.defaultCurrency;
  const [rows, setRows] = useState<Row[]>(p.durationOptions.map((o) => ({ months: String(o.months), enabled: o.enabled, amount: toMajor(o.prices.find((x) => x.currency === cur)?.amount), others: o.prices.filter((x) => x.currency !== cur) })));
  const c = p.customDuration;
  const [custom, setCustom] = useState({ enabled: c.enabled, min: String(c.minMonths), max: String(c.maxMonths), perMonth: toMajor(c.pricePerMonth.find((x) => x.currency === cur)?.amount) });
  const [busy, setBusy] = useState(false);
  const setRow = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function save() {
    for (const r of rows) if (!Number.isInteger(Number(r.months)) || Number(r.months) < 1 || !(Number(r.amount) >= 0) || r.amount === "") return toast("Each row needs a whole number of months and a price.", "error");
    setBusy(true);
    try {
      const res = await api.put<{ product: AdminProduct }>(`/admin/products/${p.id}/pricing`, {
        durationOptions: rows.map((r) => ({ months: Number(r.months), enabled: r.enabled, prices: [{ currency: cur, amount: toMinor(r.amount) }, ...r.others] })),
        customDuration: { enabled: custom.enabled, minMonths: Number(custom.min) || 1, maxMonths: Number(custom.max) || 36, pricePerMonth: custom.perMonth === "" ? [] : [{ currency: cur, amount: toMinor(custom.perMonth) }] },
      });
      onSaved(res.data.product); toast("Pricing saved.", "success");
    } catch (e) { const f = toApiFailure(e); toast(Object.values(f.fields)[0] ?? f.message, "error"); } finally { setBusy(false); }
  }

  return (
    <div>
      <h4 className="text-sm font-semibold">Subscription durations & prices ({cur})</h4>
      <div className="mt-3 space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="flex flex-wrap items-end gap-3 rounded-xl border border-white/10 p-3">
            <div className="w-28"><Input label="Months" type="number" min={1} step={1} value={r.months} onChange={(e) => setRow(i, { months: e.target.value })} /></div>
            <div className="w-36"><Input label="Price" type="number" min={0} step="0.01" value={r.amount} onChange={(e) => setRow(i, { amount: e.target.value })} /></div>
            <label className="flex h-11 items-center gap-2 text-sm"><input type="checkbox" checked={r.enabled} onChange={(e) => setRow(i, { enabled: e.target.checked })} className="h-4 w-4 accent-cyan-400" />Enabled</label>
            <span className="h-11 text-sm leading-[2.75rem] text-ink-faint">{Number(r.months) > 0 ? monthsLabel(Number(r.months)) : ""}</span>
            <button type="button" aria-label="Remove duration" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} className="ml-auto h-11 rounded-lg px-2 text-ink-muted hover:text-danger"><Trash2 className="h-4 w-4" /></button>
          </div>))}
      </div>
      <Button variant="secondary" size="sm" className="mt-3" onClick={() => setRows((r) => [...r, { months: "", enabled: true, amount: "", others: [] }])}><Plus className="h-4 w-4" aria-hidden />Add duration</Button>

      <div className="mt-6 rounded-xl border border-white/10 p-4">
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={custom.enabled} onChange={(e) => setCustom({ ...custom, enabled: e.target.checked })} className="h-4 w-4 accent-cyan-400" />Allow custom duration (priced per month)</label>
        {custom.enabled && <div className="mt-3 flex flex-wrap gap-3"><div className="w-32"><Input label="Min months" type="number" min={1} value={custom.min} onChange={(e) => setCustom({ ...custom, min: e.target.value })} /></div><div className="w-32"><Input label="Max months" type="number" min={1} value={custom.max} onChange={(e) => setCustom({ ...custom, max: e.target.value })} /></div><div className="w-40"><Input label={`Price per month`} type="number" min={0} step="0.01" value={custom.perMonth} onChange={(e) => setCustom({ ...custom, perMonth: e.target.value })} /></div></div>}
      </div>
      <Button className="mt-5" onClick={save} loading={busy}>Save pricing</Button>
    </div>
  );
}

function Files({ p, onSaved }: { p: AdminProduct; onSaved: (p: AdminProduct) => void }) {
  const { toast } = useToast();
  const [version, setVersion] = useState(""); const [notes, setNotes] = useState(""); const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  async function patch(url: string, body: object, method: "patch" = "patch") {
    try { onSaved((await api[method]<{ product: AdminProduct }>(url, body)).data.product); } catch (e) { toast(toApiFailure(e).message, "error"); }
  }

  async function upload() {
    if (!file || !version.trim()) return toast("Enter a version and choose a file.", "error");
    try {
      const { data: u } = await api.post<{ uploadUrl: string; storageKey: string; headers: Record<string, string> }>(`/admin/products/${p.id}/upload-url`, { version: version.trim(), fileName: file.name, contentType: file.type || "application/octet-stream", sizeBytes: file.size });
      setProgress(0);
      await new Promise<void>((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open("PUT", u.uploadUrl);
        for (const [k, v] of Object.entries(u.headers)) x.setRequestHeader(k, v);
        x.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
        x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(`Storage rejected the upload (${x.status}). Check the bucket CORS settings.`)));
        x.onerror = () => reject(new Error("Upload failed. Check your connection and the bucket CORS settings."));
        x.send(file);
      });
      const r = await api.post<{ product: AdminProduct }>(`/admin/products/${p.id}/versions`, { version: version.trim(), storageKey: u.storageKey, fileName: file.name, releaseNotes: notes || undefined, makeCurrent: true });
      onSaved(r.data.product); toast(`Version ${version} uploaded and set as current.`, "success"); setFile(null); setVersion(""); setNotes("");
    } catch (e) { toast(e instanceof Error && !("response" in e) ? e.message : toApiFailure(e).message, "error"); } finally { setProgress(null); }
  }

  return (
    <div>
      <h4 className="text-sm font-semibold">Downloadable files & versions</h4>
      <ul className="mt-3 divide-y divide-white/10 text-sm">
        {p.versions.length === 0 && <li className="py-2 text-ink-muted">No versions yet.</li>}
        {p.versions.map((v) => (
          <li key={v.version} className="flex flex-wrap items-center gap-3 py-2.5">
            <span className="font-medium">v{v.version}</span>{v.version === p.version && <Pill tone="info">current</Pill>}
            <span className="text-ink-muted">{v.hasFile ? `${v.fileName} · ${v.sizeBytes ? (v.sizeBytes / 1048576).toFixed(1) + " MB" : ""}` : "no file"}</span><span className="text-ink-faint">{formatDate(v.releasedAt)}</span>
            {v.hasFile && <span className="ml-auto flex gap-3">
              {v.version !== p.version && <button type="button" className="text-cyan-glow hover:underline" onClick={() => patch(`/admin/products/${p.id}/versions/${v.version}`, { makeCurrent: true })}>Make current</button>}
              <button type="button" className="text-cyan-glow hover:underline" onClick={() => patch(`/admin/products/${p.id}/versions/${v.version}`, { available: !v.available })}>{v.available ? "Disable" : "Enable"}</button>
            </span>}
          </li>))}
      </ul>
      <div className="mt-4 rounded-xl border border-white/10 p-4">
        <h5 className="text-sm font-medium">Upload a new version (replaces the file if the version exists)</h5>
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><Input label="Version" placeholder="1.1.0" value={version} onChange={(e) => setVersion(e.target.value)} /><Input label="Release notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        <div className="mt-3"><label htmlFor={`f-${p.id}`} className="mb-1.5 block text-sm font-medium">Installer / ZIP</label><input id={`f-${p.id}`} type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm text-ink-muted file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-4 file:py-2 file:text-ink" /></div>
        {progress !== null && <div className="mt-3" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><div className="h-2 overflow-hidden rounded bg-white/10"><div className="h-full bg-brand-gradient transition-all" style={{ width: `${progress}%` }} /></div><p className="mt-1 text-xs text-ink-faint">{progress}%</p></div>}
        <Button className="mt-4" onClick={upload} loading={progress !== null}><Upload className="h-4 w-4" aria-hidden />Upload & publish</Button>
      </div>
    </div>
  );
}

function ProductPanel({ initial, onGone }: { initial: AdminProduct; onGone: (id: string, archived: boolean) => void }) {
  const { toast } = useToast();
  const [p, setP] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  async function remove() {
    setRemoving(true);
    try {
      const r = await api.delete<{ removed: boolean; archived: boolean; message: string }>(`/admin/products/${p.id}`);
      toast(r.data.message, "success"); onGone(p.id, r.data.archived);
    } catch (e) { toast(toApiFailure(e).message, "error"); } finally { setRemoving(false); setConfirming(false); }
  }
  const [access, setAccess] = useState(initial.accessUrl ?? "");
  async function patch(body: object) { try { setP((await api.patch<{ product: AdminProduct }>(`/admin/products/${p.id}`, body)).data.product); toast("Saved.", "success"); } catch (e) { const f = toApiFailure(e); toast(Object.values(f.fields)[0] ?? f.message, "error"); } }
  return (
    <section className="glass p-6" aria-label={p.name}>
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-xl font-semibold">{p.name}</h3><Pill tone={stateTone(p.status)}>{p.status === "active" ? "live on website" : p.status}</Pill><Pill>{p.deliveryType === "saas" ? "hosted app" : "download"}</Pill>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-cyan-400" checked={p.status === "active"} onChange={(e) => patch({ status: e.target.checked ? "active" : "draft" })} />Show on website</label>
          <Button size="sm" variant="secondary" onClick={() => setEditing((x) => !x)}>{editing ? "Close editor" : "Edit details"}</Button>
          {confirming ? (<><span className="text-sm text-danger">Remove this product?</span><Button size="sm" onClick={remove} loading={removing}>Yes, remove</Button><Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button></>)
            : <Button size="sm" variant="ghost" onClick={() => setConfirming(true)} aria-label={`Remove ${p.name}`}><Trash2 className="h-4 w-4" aria-hidden />Remove</Button>}
        </div>
      </div>
      {editing && <div className="mt-6 rounded-xl border border-white/10 p-5"><ProductForm<AdminProduct> initial={{ id: p.id, name: p.name, tagline: p.tagline, description: p.description, features: p.features, image: p.image, supportedOS: p.supportedOS, activationLimit: p.activationLimit, deliveryType: p.deliveryType, accessUrl: p.accessUrl }} onSaved={(np) => { setP(np); setEditing(false); }} onCancel={() => setEditing(false)} /></div>}
      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        <PricingEditor key={JSON.stringify(p.durationOptions) + JSON.stringify(p.customDuration)} p={p} onSaved={setP} />
        <div className="space-y-8">
          {p.deliveryType === "download" ? <>
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={p.downloadEnabled} onChange={(e) => patch({ downloadEnabled: e.target.checked })} className="h-4 w-4 accent-cyan-400" />Downloads available to customers</label>
            <Files p={p} onSaved={setP} />
          </> : <div><h4 className="text-sm font-semibold">Application access URL</h4><p className="mt-1 text-xs text-ink-faint">Customers with an active licence are sent here from their dashboard.</p><div className="mt-3 flex items-end gap-3"><div className="flex-1"><Input label="URL" type="url" placeholder="https://app.example.com" value={access} onChange={(e) => setAccess(e.target.value)} /></div><Button variant="secondary" onClick={() => patch({ accessUrl: access })}>Save</Button></div></div>}
        </div>
      </div>
    </section>
  );
}
const stateTone = (s: string) => (s === "active" ? "ok" : s === "draft" ? "warn" : "muted") as "ok" | "warn" | "muted";

export function AdminProducts() {
  const { data, loading, error, reload, setData } = useLoad(() => api.get<{ products: AdminProduct[] }>("/admin/products").then((r) => r.data.products));
  const [adding, setAdding] = useState(false);
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">Products marked "live on website" appear on the public Products page immediately.</p>
        <Button onClick={() => setAdding((x) => !x)}><Plus className="h-4 w-4" aria-hidden />{adding ? "Close" : "Add product"}</Button>
      </div>
      {adding && <section className="glass p-6" aria-label="Add a product"><h3 className="mb-5 text-xl font-semibold">Add a new product</h3>
        <ProductForm<AdminProduct> onCancel={() => setAdding(false)} onSaved={(np) => { setData((d) => [...(d ?? []), np]); setAdding(false); }} /></section>}
      {data?.length === 0 && <p className="text-ink-muted">No products yet. Add your first one.</p>}
      {data?.map((p) => <ProductPanel key={p.id} initial={p} onGone={(id, archived) => archived ? reload() : setData((d) => (d ?? []).filter((x) => x.id !== id))} />)}
    </div>
  );
}
