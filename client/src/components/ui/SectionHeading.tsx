import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function SectionHeading({ title, children, className }: { title: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("max-w-2xl", className)}>
      <h2 className="text-3xl font-semibold sm:text-4xl">{title}</h2>
      {children && <p className="mt-4 text-base leading-relaxed text-ink-muted sm:text-lg">{children}</p>}
    </div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="container-page pb-10 pt-14 sm:pt-20">
      <h1 className="max-w-3xl text-4xl font-semibold sm:text-5xl">{title}</h1>
      {children && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-muted">{children}</p>}
    </header>
  );
}
