import type { ReactNode } from "react";
import { AlertTriangle, SearchX } from "lucide-react";
import { Button } from "./Button";

export function EmptyState({ title, body, action, icon }: { title: string; body: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="glass mx-auto flex max-w-lg flex-col items-center px-8 py-12 text-center">
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-white/[0.06] text-cyan-glow">{icon ?? <SearchX className="h-6 w-6" aria-hidden />}</div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-ink-muted">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="glass mx-auto flex max-w-lg flex-col items-center px-8 py-12 text-center">
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-danger/10 text-danger"><AlertTriangle className="h-6 w-6" aria-hidden /></div>
      <h3 className="text-lg font-semibold">We couldn't load this</h3>
      <p className="mt-2 text-sm text-ink-muted">{message}</p>
      {onRetry && <Button className="mt-6" variant="secondary" onClick={onRetry}>Try again</Button>}
    </div>
  );
}
