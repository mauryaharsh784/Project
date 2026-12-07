import { Link } from "react-router-dom";
import { PageHeader } from "@/components/ui/SectionHeading";
import { Accordion } from "@/components/ui/Accordion";
import { FAQS } from "@/lib/site";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

export default function FAQ() {
  useDocumentTitle("FAQ");
  return (
    <>
      <PageHeader title="Frequently asked questions">Answers about buying, activating and managing your Cyantra licence.</PageHeader>
      <section className="container-page max-w-3xl pb-8" style={{ marginLeft: "auto", marginRight: "auto" }}>
        <Accordion items={FAQS} />
        <p className="mt-8 text-sm text-ink-muted">Still stuck? <Link to="/contact" className="text-cyan-glow underline underline-offset-4">Contact support</Link>.</p>
      </section>
    </>
  );
}
