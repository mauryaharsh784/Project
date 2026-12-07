import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Badge({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "cyan" }) {
  return (
    <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium", tone === "cyan" ? "bg-cyan-glow/10 text-cyan-glow" : "bg-white/[0.07] text-ink-muted")}>
      {children}
    </span>
  );
}
