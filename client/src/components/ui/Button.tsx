import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";

const base = "relative inline-flex items-center justify-center gap-2 rounded-xl font-medium transition duration-150 hover:-translate-y-px active:translate-y-0 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-60 select-none";
const variants: Record<Variant, string> = {
  primary: "bg-brand-gradient text-abyss shadow-glow hover:brightness-110",
  secondary: "border border-white/15 bg-white/[0.05] text-ink backdrop-blur hover:bg-white/[0.1]",
  ghost: "text-ink-muted hover:bg-white/[0.06] hover:text-ink",
};
const sizes: Record<Size, string> = { sm: "h-9 px-3.5 text-sm", md: "h-11 px-5 text-sm", lg: "h-12 px-7 text-base" };

interface Common { variant?: Variant; size?: Size; loading?: boolean; className?: string; children: ReactNode }
type ButtonProps = Common & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & { to?: undefined };
type LinkButtonProps = Common & Omit<LinkProps, "className" | "children"> & { to: string };

export const Button = forwardRef<HTMLButtonElement, ButtonProps | LinkButtonProps>(function Button(props, ref) {
  const { variant = "primary", size = "md", loading, className, children, ...rest } = props;
  const cls = cn(base, variants[variant], sizes[size], className);
  if ("to" in rest && rest.to) {
    return <Link className={cls} {...(rest as Omit<LinkButtonProps, keyof Common>)}>{children}</Link>;
  }
  const { disabled, type = "button", ...btn } = rest as Omit<ButtonProps, keyof Common>;
  return (
    <button ref={ref} type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...btn}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});
