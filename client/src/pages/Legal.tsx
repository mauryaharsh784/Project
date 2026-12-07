import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { PageHeader } from "@/components/ui/SectionHeading";
import { SUPPORT_EMAIL } from "@/lib/site";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const UPDATED = "29 November 2026";

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  useDocumentTitle(title);
  return (
    <>
      <PageHeader title={title}>Last updated {UPDATED}</PageHeader>
      <article className="container-page max-w-3xl pb-8" style={{ marginLeft: "auto", marginRight: "auto" }}>
        <div role="note" className="flex gap-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-200">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <p>Template text for development. Have a qualified lawyer review and adapt it to Cyantra's company details and the jurisdictions you sell in before launch, then remove this notice.</p>
        </div>
        <div className="prose-legal">{children}</div>
      </article>
    </>
  );
}

const Contact = () => <p>Questions about this page: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> or our <Link to="/contact">contact form</Link>.</p>;

export function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <h2>Information we collect</h2>
      <ul><li>Account details: your name, email address and a hashed password.</li><li>Order details: products purchased, order and payment status, and the payment provider's transaction reference.</li><li>Licence and device details: activation records and a hashed device identifier you supply when activating.</li><li>Messages you send us through the contact form and support requests.</li></ul>
      <h2>Information we do not collect</h2>
      <p>Card numbers are entered on the payment provider's page (Stripe or PayPal) and are never sent to or stored on our servers.</p>
      <h2>How we use information</h2>
      <p>To process orders, issue and manage licences, send transactional email (receipts, licence keys, password resets, expiry reminders), provide support, prevent fraud and abuse, and meet legal obligations. We send marketing email only to people who subscribe to our newsletter.</p>
      <h2>Sharing</h2>
      <p>We share data with service providers that help us operate, such as payment processing and email delivery, only as needed to provide those services. We do not sell personal information.</p>
      <h2>Retention and your rights</h2>
      <p>We keep order and licence records for as long as needed for accounting, legal and support purposes. Depending on where you live, you may have rights to access, correct, delete or export your data. Contact us to make a request.</p>
      <h2>Cookies</h2>
      <p>We use strictly necessary cookies to keep you signed in. These are HTTP-only and not readable by scripts on the page.</p>
      <h2>Contact</h2><Contact />
    </LegalPage>
  );
}

export function Terms() {
  return (
    <LegalPage title="Terms and Conditions">
      <h2>Using Cyantra</h2>
      <p>By creating an account or buying a product you agree to these terms. You must provide accurate account information and keep your login and activation keys confidential.</p>
      <h2>Licences</h2>
      <p>A purchase grants a non-transferable licence to use the product on up to the number of devices stated on the product page, for the licence period. Licences are tied to your account. Sharing, reselling or publishing activation keys is not allowed and may lead to revocation without refund.</p>
      <h2>Payment</h2>
      <p>Prices are shown before checkout. Payments are processed by our payment providers. A licence is issued only after the provider confirms your payment.</p>
      <h2>Acceptable use</h2>
      <p>Use our software only on systems you own or are authorised to protect. Do not attempt to bypass licensing, reverse engineer the software except where law allows, or interfere with our services.</p>
      <h2>Availability and updates</h2>
      <p>We work to keep services available but do not guarantee uninterrupted access. We may update products and these terms; material changes will be announced by email or on this site.</p>
      <h2>Liability</h2>
      <p>No security product can guarantee protection against every threat. To the extent the law allows, our liability is limited to the amount you paid for the affected product in the preceding twelve months.</p>
      <h2>Contact</h2><Contact />
    </LegalPage>
  );
}

export function Refund() {
  return (
    <LegalPage title="Refund Policy">
      <h2>Refund window</h2>
      <p>You can request a refund within 14 days of purchase if the product doesn't work as described and our support team can't resolve the problem.</p>
      <h2>How to request one</h2>
      <p>Contact us from the <Link to="/contact?topic=billing">contact form</Link> with your order number. We'll confirm the outcome by email.</p>
      <h2>What happens when we refund</h2>
      <ul><li>The refund is returned to the original payment method through the payment provider. Timing depends on your bank or card issuer.</li><li>The licence linked to the order is revoked and stops activating or working on devices.</li><li>You'll receive an email confirming the refund.</li></ul>
      <h2>Not eligible</h2>
      <p>Licences revoked for breaching our Terms, and requests made after the refund window, are not eligible except where consumer law requires otherwise.</p>
      <h2>Contact</h2><Contact />
    </LegalPage>
  );
}
