import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { ShieldHero } from "@/components/brand/ShieldHero";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Accordion } from "@/components/ui/Accordion";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { ProductGrid } from "@/components/products/ProductGrid";
import { Testimonials } from "@/components/home/Testimonials";
import { NewsletterForm } from "@/components/layout/NewsletterForm";
import { useProducts } from "@/hooks/useProducts";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { FAQS, SECURITY_FEATURES, SERVICES, WHY } from "@/lib/site";

export default function Home() {
  useDocumentTitle();
  const { data, state, error, reload, usingSample } = useProducts();

  return (
    <>
      <section className="container-page grid items-center gap-10 pb-16 pt-12 sm:pt-20 lg:grid-cols-[1.15fr_.85fr] lg:pb-24">
        <div>
          <h1 className="text-4xl font-semibold leading-[1.08] sm:text-6xl">Secure Your Digital World with Cyantra</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-muted">
            Security software that protects your websites and devices from attacks and malware. Buy a licence, activate it in minutes and see what's being blocked from your dashboard.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Button to="/products" size="lg">Explore Products <ArrowRight className="h-5 w-5" aria-hidden /></Button>
            <Button to="/contact?topic=demo" variant="secondary" size="lg">Request a Demo</Button>
          </div>
          <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-muted">
            {["Secure card payments through Stripe", "Licence key sent by email", "Refunds within our policy window"].map((t) => (
              <li key={t} className="flex items-center gap-2"><Check className="h-4 w-4 text-cyan-glow" aria-hidden />{t}</li>
            ))}
          </ul>
        </div>
        <div className="mx-auto w-full max-w-sm lg:max-w-none"><ShieldHero className="h-auto w-full drop-shadow-[0_0_60px_rgba(47,107,255,.35)]" /></div>
      </section>

      <section className="section container-page" aria-labelledby="products-h">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading title="Two focused products, one licence each">Pick the protection you need. Each licence covers a set number of devices and includes support.</SectionHeading>
          <Button to="/products" variant="secondary">View all products</Button>
        </div>
        <h2 id="products-h" className="sr-only">Product highlights</h2>
        <div className="mt-10">
          {usingSample && <p className="mb-4 rounded-lg border border-cyan-glow/30 bg-cyan-glow/5 px-4 py-2 text-sm text-cyan-glow">The API isn't reachable, so you're seeing the bundled sample catalogue (development only).</p>}
          {state === "error" ? <ErrorState message={error} onRetry={reload} />
            : state === "ready" && data.length === 0 ? <EmptyState title="No products available yet" body="Products appear here once an administrator publishes them." />
            : <ProductGrid products={data} loading={state === "loading"} />}
        </div>
      </section>

      <section className="section container-page" aria-labelledby="services-h">
        <div className="grid gap-12 lg:grid-cols-[.8fr_1.2fr]">
          <div>
            <SectionHeading title="Security services beyond the software">Our team can help you set up, tune and understand your protection.</SectionHeading>
            <Button to="/services" variant="secondary" className="mt-8">See all services</Button>
            <h2 id="services-h" className="sr-only">Services</h2>
          </div>
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {SERVICES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="border-t border-white/10 py-6">
                <div className="flex items-center gap-3"><Icon className="h-5 w-5 text-cyan-glow" aria-hidden /><h3 className="text-base font-semibold">{title}</h3></div>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section container-page" aria-labelledby="why-h">
        <SectionHeading title="Why choose Cyantra" />
        <h2 id="why-h" className="sr-only">Why choose Cyantra</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {WHY.map((w) => (
            <div key={w.title} className="glass p-7">
              <h3 className="text-lg font-semibold">{w.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">{w.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section container-page" aria-labelledby="sec-h">
        <SectionHeading title="How we protect your purchase and your data">The same care we put into our products goes into how you buy, activate and manage them.</SectionHeading>
        <h2 id="sec-h" className="sr-only">Security features</h2>
        <ul className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {SECURITY_FEATURES.map(({ icon: Icon, title, body }) => (
            <li key={title} className="bg-navy-900/90 p-7">
              <Icon className="h-6 w-6 text-cyan-glow" aria-hidden />
              <h3 className="mt-4 text-base font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <Testimonials />

      <section className="section container-page" aria-labelledby="faq-h">
        <div className="grid gap-10 lg:grid-cols-[.7fr_1.3fr]">
          <div>
            <SectionHeading title="Questions before you buy">Short answers to what customers ask most. Anything else, <Link to="/contact" className="text-cyan-glow underline underline-offset-4">ask us</Link>.</SectionHeading>
            <h2 id="faq-h" className="sr-only">Frequently asked questions</h2>
          </div>
          <div>
            <Accordion items={FAQS.slice(0, 5)} />
            <Link to="/faq" className="mt-5 inline-flex items-center gap-1.5 text-sm text-cyan-glow hover:underline">Read every question <ArrowRight className="h-4 w-4" aria-hidden /></Link>
          </div>
        </div>
      </section>

      <section className="container-page pb-4" aria-labelledby="news-h">
        <div className="glass relative overflow-hidden p-8 sm:p-12">
          <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-electric/25 blur-3xl" />
          <div className="relative grid items-center gap-8 md:grid-cols-2">
            <div>
              <h2 id="news-h" className="text-2xl font-semibold sm:text-3xl">Get security updates in your inbox</h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">Product releases and practical security guidance. No spam, and you can unsubscribe at any time.</p>
            </div>
            <NewsletterForm />
          </div>
        </div>
      </section>
    </>
  );
}
