import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/cn";

const TONES: Record<string, string> = {
  ok: "bg-ok/15 text-ok", warn: "bg-amber-400/15 text-amber-300", bad: "bg-danger/15 text-danger", info: "bg-cyan-glow/10 text-cyan-glow", muted: "bg-white/[0.07] text-ink-muted",
};
export const Pill = ({ tone = "muted", children }: { tone?: keyof typeof TONES; children: ReactNode }) =>
  <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize", TONES[tone])}>{children}</span>;

export const stateTone = (s: string) => (s === "active" || s === "paid" || s === "sent" || s === "succeeded" || s === "completed" ? "ok" : s === "expired" || s === "pending" || s === "sending" || s === "partially_refunded" ? "warn" : s === "revoked" || s === "failed" || s === "refunded" || s === "cancelled" || s === "blocked" ? "bad" : "muted");

/** Copy-to-clipboard button with visible + screen-reader confirmation. */
export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); }
    catch { const t = document.createElement("textarea"); t.value = value; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
    setDone(true); window.setTimeout(() => setDone(false), 2000);
  }
  return (
    <button type="button" onClick={copy} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.05] px-3 text-sm font-medium hover:bg-white/[0.1]">
      {done ? <Check className="h-4 w-4 text-ok" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}

export function Pager({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-ink-muted">
      <span>{total} result{total === 1 ? "" : "s"}</span>
      <div className="flex items-center gap-2">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-lg border border-white/15 px-3 py-1.5 disabled:opacity-40">Previous</button>
        <span>Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="rounded-lg border border-white/15 px-3 py-1.5 disabled:opacity-40">Next</button>
      </div>
    </div>
  );
}

/** Horizontally scrollable table wrapper so wide admin tables stay usable on phones. */
export const TableWrap = ({ children }: { children: ReactNode }) => <div className="glass overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">{children}</table></div>;
export const Th = ({ children }: { children?: ReactNode }) => <th scope="col" className="whitespace-nowrap border-b border-white/10 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-faint">{children}</th>;
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cn("border-b border-white/5 px-4 py-3 align-top", className)}>{children}</td>;
