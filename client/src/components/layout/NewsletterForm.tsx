import { useState, type FormEvent } from "react";
import { api, toApiFailure } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/context/ToastContext";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function NewsletterForm() {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setError("Enter a valid email address.");
    setError(""); setBusy(true);
    try {
      await api.post("/newsletter", { email: email.trim(), website: trap });
      setDone(true); setEmail("");
      toast("You're subscribed. We'll only email you about Cyantra news and security updates.", "success");
    } catch (err) {
      const f = toApiFailure(err);
      setError(f.fields.email ?? f.message);
    } finally { setBusy(false); }
  }

  if (done) return <p role="status" className="text-sm text-ok">Thanks for subscribing. You can unsubscribe from any email.</p>;

  return (
    <form onSubmit={onSubmit} noValidate className="w-full max-w-md" aria-label="Newsletter subscription">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="nl-email" className="sr-only">Email address</label>
          <input id="nl-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com"
            aria-invalid={error ? true : undefined} aria-describedby={error ? "nl-err" : undefined}
            className="h-11 w-full rounded-xl border border-white/10 bg-navy-900/70 px-4 text-sm text-ink placeholder:text-ink-faint focus:border-cyan-glow/60 focus:outline-none focus:ring-2 focus:ring-cyan-glow/30" />
        </div>
        <Button type="submit" loading={busy}>Subscribe</Button>
      </div>
      {/* Honeypot: hidden from people and assistive tech, bots fill it in. */}
      <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label></div>
      {error && <p id="nl-err" role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </form>
  );
}
