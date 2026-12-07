import { Quote } from "lucide-react";
import { TESTIMONIALS } from "@/lib/site";
import { SectionHeading } from "@/components/ui/SectionHeading";

/** Renders nothing until genuine, permissioned customer testimonials are added to lib/site.ts. */
export function Testimonials() {
  if (TESTIMONIALS.length === 0) return null;
  return (
    <section className="section container-page" aria-labelledby="testimonials-h">
      <SectionHeading title="What customers say" />
      <h2 id="testimonials-h" className="sr-only">Customer testimonials</h2>
      <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {TESTIMONIALS.map((t) => (
          <figure key={t.name} className="glass p-6">
            <Quote className="h-6 w-6 text-cyan-glow" aria-hidden />
            <blockquote className="mt-4 text-sm leading-relaxed text-ink">{t.quote}</blockquote>
            <figcaption className="mt-5 text-sm"><span className="font-medium">{t.name}</span><span className="text-ink-muted">, {t.role}</span></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
