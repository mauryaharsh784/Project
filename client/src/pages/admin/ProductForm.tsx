import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { api, toApiFailure } from "@/lib/api";
import { useToast } from "@/context/ToastContext";
import { monthsLabel } from "@/lib/format";

export interface ProductDetails {
  id?: string; name: string; tagline?: string; description: string; features: string[]; image?: string; supportedOS: string[];
  activationLimit: number; deliveryType: "saas" | "download"; accessUrl?: string;
}
const OSES = ["windows", "macos", "linux", "android", "ios", "web"];
const PRESET_MONTHS = [1, 3, 6, 12, 24];

/** Used both to add a new product (with starting prices) and to edit the details of an existing one. */
export function ProductForm<T>({ initial, onSaved, onCancel }: { initial?: ProductDetails; onSaved: (p: T) => void; onCancel: () => void }) {
  const { toast } = useToast();
  const editing = Boolean(initial?.id);
  const [v, setV] = useState({
    name: initial?.name ?? "", tagline: initial?.tagline ?? "", description: initial?.description ?? "", features: (initial?.features ?? []).join("\n"),
    image: initial?.image ?? "", supportedOS: initial?.supportedOS ?? ["windows"], activationLimit: String(initial?.activationLimit ?? 2),
    deliveryType: initial?.deliveryType ?? "download", accessUrl: initial?.accessUrl ?? "", publish: true,
  });
  const [prices, setPrices] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v, val: unknown) => setV((x) => ({ ...x, [k]: val }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (v.name.trim().length < 2) local.name = "Enter the product name.";
    if (v.description.trim().length < 10) local.description = "Describe the product (at least 10 characters).";
    const options = PRESET_MONTHS.filter((m) => prices[m] !== undefined && prices[m] !== "" && Number(prices[m]) >= 0).map((m) => ({ months: m, amount: Math.round(Number(prices[m]) * 100) }));
    if (!editing && options.length === 0) local.durationOptions = "Enter a price for at least one duration.";
    setErrors(local);
    if (Object.keys(local).length) return;

    const common = {
      name: v.name.trim(), tagline: v.tagline.trim(), description: v.description.trim(), features: v.features.split("\n").map((s) => s.trim()).filter(Boolean),
      image: v.image.trim(), supportedOS: v.supportedOS, activationLimit: Number(v.activationLimit) || 1, accessUrl: v.accessUrl.trim(),
    };
    setBusy(true);
    try {
      const r = editing
        ? await api.patch<{ product: T }>(`/admin/products/${initial!.id}`, common)
        : await api.post<{ product: T }>("/admin/products", { ...common, deliveryType: v.deliveryType, publish: v.publish, durationOptions: options });
      toast(editing ? "Product updated." : v.publish ? "Product added and live on the website." : "Product saved as a draft.", "success");
      onSaved(r.data.product);
    } catch (err) {
      const f = toApiFailure(err); setErrors(f.fields); toast(f.message, "error");
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5" aria-label={editing ? "Edit product details" : "Add a product"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Product name" value={v.name} onChange={(e) => set("name", e.target.value)} error={errors.name} />
        <Input label="Short tagline (optional)" value={v.tagline} onChange={(e) => set("tagline", e.target.value)} error={errors.tagline} />
      </div>
      <Textarea label="Description" value={v.description} onChange={(e) => set("description", e.target.value)} error={errors.description} />
      <Textarea label="Features (one per line)" rows={4} value={v.features} onChange={(e) => set("features", e.target.value)} error={errors.features} />
      <Input label="Image (optional)" placeholder="https://… or /products/siteguard.svg" value={v.image} onChange={(e) => set("image", e.target.value)} error={errors.image} hint="Leave empty to use the default illustration. Use a link to an image you host." />
      <fieldset><legend className="mb-1.5 text-sm font-medium">Works on</legend>
        <div className="flex flex-wrap gap-4">{OSES.map((o) => <label key={o} className="flex items-center gap-2 text-sm capitalize"><input type="checkbox" className="h-4 w-4 accent-cyan-400" checked={v.supportedOS.includes(o)} onChange={(e) => set("supportedOS", e.target.checked ? [...v.supportedOS, o] : v.supportedOS.filter((x) => x !== o))} />{o === "macos" ? "macOS" : o}</label>)}</div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        {!editing && <Select label="Delivery" value={v.deliveryType} onChange={(e) => set("deliveryType", e.target.value)}><option value="download">Downloadable file</option><option value="saas">Hosted application</option></Select>}
        <Input label="Devices per licence" type="number" min={1} max={100} value={v.activationLimit} onChange={(e) => set("activationLimit", e.target.value)} />
        {(editing ? initial?.deliveryType === "saas" : v.deliveryType === "saas") && <Input label="Application URL" type="url" placeholder="https://app.example.com" value={v.accessUrl} onChange={(e) => set("accessUrl", e.target.value)} error={errors.accessUrl} />}
      </div>

      {!editing && (
        <fieldset className="rounded-xl border border-white/10 p-4">
          <legend className="px-2 text-sm font-medium">Prices in USD (leave a duration empty to not offer it)</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-5">
            {PRESET_MONTHS.map((m) => <Input key={m} label={monthsLabel(m).replace(/ \(.*\)/, "")} type="number" min={0} step="0.01" placeholder="e.g. 10" value={prices[m] ?? ""} onChange={(e) => setPrices({ ...prices, [m]: e.target.value })} />)}
          </div>
          {errors.durationOptions && <p role="alert" className="mt-2 text-xs text-danger">{errors.durationOptions}</p>}
          <p className="mt-2 text-xs text-ink-faint">You can add other durations, a custom length, and upload the download file after saving.</p>
        </fieldset>
      )}
      {!editing && <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4 accent-cyan-400" checked={v.publish} onChange={(e) => set("publish", e.target.checked)} />Publish now (show on the live website)</label>}

      <div className="flex gap-3"><Button type="submit" loading={busy}>{editing ? "Save details" : "Add product"}</Button><Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button></div>
    </form>
  );
}
