import { useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { api, apiUrl, toApiFailure } from "@/lib/api";
import { useToast } from "@/context/ToastContext";
import type { LicenseView } from "@/lib/types";

interface AccessResponse { type: "download" | "saas"; url: string; fileName?: string }

/** Unlocks the purchased product: a one-time authenticated download link, or the hosted application. Server re-checks licence status on every click. */
export function LicenseActions({ license, size = "md" }: { license: LicenseView; size?: "sm" | "md" | "lg" }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const slug = license.product?.slug;
  if (license.state !== "active") {
    return <Button to={slug ? `/products/${slug}` : "/products"} size={size} variant="secondary">{license.state === "expired" ? "Renew subscription" : "View product"}</Button>;
  }
  async function go() {
    setBusy(true);
    try {
      const r = await api.post<AccessResponse>(`/licenses/${license.id}/access`, {});
      if (r.data.type === "saas") window.open(r.data.url, "_blank", "noopener,noreferrer");
      else window.location.assign(apiUrl(r.data.url));
    } catch (e) { toast(toApiFailure(e).message, "error"); }
    finally { setBusy(false); }
  }
  const saas = license.product?.deliveryType === "saas";
  return <Button size={size} onClick={go} loading={busy}>{saas ? <ExternalLink className="h-4 w-4" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}{saas ? "Open application" : "Download product"}</Button>;
}
