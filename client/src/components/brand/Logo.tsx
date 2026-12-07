import { Link } from "react-router-dom";

export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs><linearGradient id="lm" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#2F6BFF" /><stop offset="1" stopColor="#22D3EE" /></linearGradient></defs>
      <path d="M32 6 11 15v15c0 13 9 22 21 28 12-6 21-15 21-28V15L32 6Z" fill="rgba(47,107,255,.12)" stroke="url(#lm)" strokeWidth="4" strokeLinejoin="round" />
      <path d="M42 26a11 11 0 1 0 0 12" fill="none" stroke="#E8EFFF" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Cyantra home">
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight">Cyantra</span>
    </Link>
  );
}
