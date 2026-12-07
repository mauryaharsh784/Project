import { Link } from "react-router-dom";
import { Mail } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { SUPPORT_EMAIL } from "@/lib/site";

const cols = [
  { title: "Products", links: [{ to: "/products/siteguard", label: "Cyantra SiteGuard" }, { to: "/products/malwarex", label: "Cyantra MalwareX" }, { to: "/products", label: "All products" }] },
  { title: "Company", links: [{ to: "/about", label: "About us" }, { to: "/services", label: "Services" }, { to: "/faq", label: "FAQ" }, { to: "/contact", label: "Contact us" }] },
  { title: "Legal", links: [{ to: "/privacy", label: "Privacy Policy" }, { to: "/terms", label: "Terms and Conditions" }, { to: "/refund-policy", label: "Refund Policy" }] },
];

export function Footer() {
  return (
    <footer className="mt-24 border-t border-white/10 bg-navy-900/60">
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-muted">Cybersecurity software that protects websites and devices from attacks and malware.</p>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="mt-5 inline-flex items-center gap-2 text-sm text-ink-muted hover:text-cyan-glow"><Mail className="h-4 w-4" aria-hidden />{SUPPORT_EMAIL}</a>
        </div>
        {cols.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <h2 className="font-display text-sm font-semibold">{c.title}</h2>
            <ul className="mt-4 space-y-2.5">
              {c.links.map((l) => <li key={l.to}><Link to={l.to} className="text-sm text-ink-muted transition-colors hover:text-cyan-glow">{l.label}</Link></li>)}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/10 py-5">
        <p className="container-page text-xs text-ink-faint">© {new Date().getFullYear()} Cyantra – Cyber Security Solutions. All rights reserved.</p>
      </div>
    </footer>
  );
}
