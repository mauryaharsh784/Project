import { PageHeader } from "@/components/ui/SectionHeading";
import { Button } from "@/components/ui/Button";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const principles = [
  { t: "Say what happened", b: "A security alert that nobody understands doesn't protect anyone. We write findings in plain language and say what to do next." },
  { t: "Collect only what we need", b: "We keep the data required to sell, license and support our software, and nothing beyond that. Card details stay with the payment provider." },
  { t: "Make the safe path the easy one", b: "Licences, activation and account security are designed so that the secure option is also the simplest one for customers." },
];

export default function About() {
  useDocumentTitle("About us");
  return (
    <>
      <PageHeader title="About Cyantra">Cyantra is a cybersecurity company that builds and sells security software to businesses and individuals in the United States and around the world.</PageHeader>
      <section className="container-page grid gap-12 pb-8 lg:grid-cols-[1.1fr_.9fr]">
        <div className="space-y-5 text-base leading-relaxed text-ink-muted">
          <p>We started from a simple observation: most security tools ask customers to become experts before they get any protection. Cyantra products do one job each and explain themselves as they work.</p>
          <p>Our first products are <strong className="font-medium text-ink">SiteGuard</strong>, which protects websites from attacks and weaknesses, and <strong className="font-medium text-ink">MalwareX</strong>, which finds and removes malware from devices. Alongside them we offer scanning, monitoring and consulting services for teams that want hands-on help.</p>
          <p>Every purchase is checked with the payment provider before a licence is issued, and every licence can be managed from a customer dashboard.</p>
        </div>
        <div className="space-y-4">
          {principles.map((p) => (
            <div key={p.t} className="glass p-6"><h2 className="text-lg font-semibold">{p.t}</h2><p className="mt-2 text-sm leading-relaxed text-ink-muted">{p.b}</p></div>
          ))}
        </div>
      </section>
      <section className="container-page pt-10"><div className="flex flex-wrap gap-3"><Button to="/products">See our products</Button><Button to="/contact" variant="secondary">Contact us</Button></div></section>
    </>
  );
}
