import { PageHeader } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";
import { SERVICES } from "@/lib/site";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

export default function Services() {
  useDocumentTitle("Services");
  return (
    <>
      <PageHeader title="Services that keep you protected">Software handles the everyday work. Our services cover the parts that need a person: setting up, investigating and advising.</PageHeader>
      <section className="container-page pb-8">
        <ul className="grid gap-6 md:grid-cols-2">
          {SERVICES.map(({ icon: Icon, title, body }) => (
            <li key={title} className="glass flex gap-5 p-7 transition-colors hover:border-cyan-glow/30">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-gradient/20 text-cyan-glow ring-1 ring-cyan-glow/25"><Icon className="h-6 w-6" aria-hidden /></div>
              <div><h2 className="text-lg font-semibold">{title}</h2><p className="mt-2 text-sm leading-relaxed text-ink-muted">{body}</p></div>
            </li>
          ))}
        </ul>
        <div className="glass mt-12 flex flex-col items-start justify-between gap-6 p-8 sm:flex-row sm:items-center">
          <div><h2 className="text-xl font-semibold">Not sure which service you need?</h2><p className="mt-1 text-sm text-ink-muted">Describe your setup and we'll suggest where to start.</p></div>
          <div className="flex gap-3"><Button to="/contact?topic=sales">Talk to us</Button><Button to="/contact?topic=demo" variant="secondary">Request a demo</Button></div>
        </div>
      </section>
    </>
  );
}
