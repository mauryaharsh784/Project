import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock, Mail } from "lucide-react";
import { PageHeader } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { api, toApiFailure } from "@/lib/api";
import { SUPPORT_EMAIL } from "@/lib/site";
import type { ContactCategory } from "@/lib/types";
import { useToast } from "@/context/ToastContext";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const CATEGORIES: { value: ContactCategory; label: string }[] = [
  { value: "demo", label: "Request a demo" }, { value: "sales", label: "Sales question" }, { value: "technical", label: "Technical support" },
  { value: "billing", label: "Billing" }, { value: "license", label: "Licence or activation" }, { value: "general", label: "Something else" },
];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateContact(v: { name: string; email: string; subject: string; message: string }) {
  const e: Record<string, string> = {};
  if (v.name.trim().length < 2) e.name = "Enter your name (at least 2 characters).";
  if (!EMAIL.test(v.email.trim())) e.email = "Enter a valid email address.";
  if (v.subject.trim().length < 3) e.subject = "Add a short subject (at least 3 characters).";
  if (v.message.trim().length < 10) e.message = "Tell us a little more (at least 10 characters).";
  return e;
}

export default function Contact() {
  useDocumentTitle("Contact us");
  const { toast } = useToast();
  const [params] = useSearchParams();
  const topic = params.get("topic");
  const initialCategory = CATEGORIES.some((c) => c.value === topic) ? (topic as ContactCategory) : "general";
  const productName = params.get("product");

  const [form, setForm] = useState({
    name: "", email: "", company: "", category: initialCategory, website: "",
    subject: initialCategory === "demo" ? `Demo request${productName ? `: ${productName}` : ""}` : "", message: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validateContact(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const r = await api.post<{ ticketNumber?: string }>("/contact", { ...form, company: form.company.trim() || undefined });
      setTicket(r.data.ticketNumber ?? "received");
      toast("Message sent. We'll reply by email.", "success");
    } catch (err) {
      const f = toApiFailure(err);
      setErrors(f.fields);
      toast(f.message, "error");
    } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Contact us">Ask a question, request a demo or get help with your licence. We reply by email.</PageHeader>
      <section className="container-page grid gap-8 pb-8 lg:grid-cols-[1.4fr_.6fr]">
        <div className="glass p-6 sm:p-8">
          {ticket ? (
            <div role="status" className="py-8 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-ok" aria-hidden />
              <h2 className="mt-4 text-2xl font-semibold">Thanks, we've got your message</h2>
              <p className="mt-2 text-sm text-ink-muted">{ticket !== "received" ? <>Your reference is <span className="font-mono text-ink">{ticket}</span>. </> : null}We'll reply to {form.email}.</p>
              <Button className="mt-6" variant="secondary" onClick={() => { setTicket(null); setForm((f) => ({ ...f, subject: "", message: "" })); }}>Send another message</Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="space-y-5" aria-label="Contact form">
              <div className="grid gap-5 sm:grid-cols-2">
                <Input label="Your name" autoComplete="name" value={form.name} onChange={set("name")} error={errors.name} />
                <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set("email")} error={errors.email} />
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <Input label="Company (optional)" autoComplete="organization" value={form.company} onChange={set("company")} error={errors.company} />
                <Select label="What is this about?" value={form.category} onChange={set("category")} error={errors.category}>
                  {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </Select>
              </div>
              <Input label="Subject" value={form.subject} onChange={set("subject")} error={errors.subject} />
              <Textarea label="Message" value={form.message} onChange={set("message")} error={errors.message} hint="Please don't include passwords or full licence keys." />
              <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} /></label></div>
              <Button type="submit" size="lg" loading={busy}>Send message</Button>
            </form>
          )}
        </div>
        <aside className="space-y-4">
          <div className="glass p-6"><Mail className="h-5 w-5 text-cyan-glow" aria-hidden /><h2 className="mt-3 font-semibold">Email</h2><a href={`mailto:${SUPPORT_EMAIL}`} className="mt-1 block break-all text-sm text-ink-muted hover:text-cyan-glow">{SUPPORT_EMAIL}</a></div>
          <div className="glass p-6"><Clock className="h-5 w-5 text-cyan-glow" aria-hidden /><h2 className="mt-3 font-semibold">Response time</h2><p className="mt-1 text-sm text-ink-muted">We answer every message by email. Licence and billing questions are handled first.</p></div>
        </aside>
      </section>
    </>
  );
}
