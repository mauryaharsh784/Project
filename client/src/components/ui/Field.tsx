import { forwardRef, useId, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface Shared { label: string; error?: string; hint?: string }

const control = "w-full rounded-xl border bg-navy-900/70 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint transition-colors focus:border-cyan-glow/60 focus:outline-none focus:ring-2 focus:ring-cyan-glow/30";

function Wrap({ id, label, error, hint, children }: Shared & { id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1.5 text-xs text-ink-faint">{hint}</p>}
      {error && <p id={`${id}-err`} role="alert" className="mt-1.5 text-xs text-danger">{error}</p>}
    </div>
  );
}

const aria = (id: string, error?: string, hint?: string) => ({
  id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-err` : hint ? `${id}-hint` : undefined,
});

export const Input = forwardRef<HTMLInputElement, Shared & InputHTMLAttributes<HTMLInputElement>>(function Input({ label, error, hint, className, ...p }, ref) {
  const id = useId();
  return <Wrap id={id} label={label} error={error} hint={hint}><input ref={ref} {...aria(id, error, hint)} className={cn(control, error ? "border-danger/70" : "border-white/10", className)} {...p} /></Wrap>;
});

export const Textarea = forwardRef<HTMLTextAreaElement, Shared & TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ label, error, hint, className, ...p }, ref) {
  const id = useId();
  return <Wrap id={id} label={label} error={error} hint={hint}><textarea ref={ref} rows={5} {...aria(id, error, hint)} className={cn(control, "resize-y", error ? "border-danger/70" : "border-white/10", className)} {...p} /></Wrap>;
});

export const Select = forwardRef<HTMLSelectElement, Shared & SelectHTMLAttributes<HTMLSelectElement>>(function Select({ label, error, hint, className, children, ...p }, ref) {
  const id = useId();
  return <Wrap id={id} label={label} error={error} hint={hint}><select ref={ref} {...aria(id, error, hint)} className={cn(control, error ? "border-danger/70" : "border-white/10", className)} {...p}>{children}</select></Wrap>;
});
