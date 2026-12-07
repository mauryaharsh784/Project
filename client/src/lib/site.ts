import { Bug, ScanSearch, ShieldCheck, Activity, MessagesSquare, Headset, Lock, KeyRound, FileSearch, Bell, Fingerprint, ServerCog, type LucideIcon } from "lucide-react";

export const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL ?? "support@yourdomain.com";

export const NAV = [
  { to: "/", label: "Home" },
  { to: "/products", label: "Products" },
  { to: "/services", label: "Services" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
] as const;

export interface Service { icon: LucideIcon; title: string; body: string }

export const SERVICES: Service[] = [
  { icon: ShieldCheck, title: "Website security", body: "Hardening, firewall rules and attack blocking for the sites your business depends on, tuned to how each site actually works." },
  { icon: Bug, title: "Malware detection", body: "Scanning and clean-up for servers and devices, with clear reports on what was found, where it came from and what was removed." },
  { icon: ScanSearch, title: "Vulnerability scanning", body: "Regular scans that find outdated software, weak configuration and exposed services, ranked by how urgently each needs fixing." },
  { icon: Activity, title: "Security monitoring", body: "Continuous watch over file changes, suspicious logins and unusual traffic, with alerts that say what happened and what to do." },
  { icon: MessagesSquare, title: "Cybersecurity consulting", body: "Practical advice on policies, incident response and security reviews, written for the people who have to act on it." },
  { icon: Headset, title: "Technical support", body: "Help with installation, activation and day-to-day use from people who know the products, reachable by email and the support form." },
];

export interface Feature { icon: LucideIcon; title: string; body: string }

export const SECURITY_FEATURES: Feature[] = [
  { icon: Lock, title: "Payments verified server-side", body: "Licences are issued only after the payment provider confirms the payment through a signed message to our server." },
  { icon: KeyRound, title: "Keys protected at rest", body: "Keys are verified against a one-way hash. Your own copy is encrypted and shown only to you, signed in, and in your receipt email." },
  { icon: Fingerprint, title: "Device-limited activation", body: "Each licence has a set number of devices. Extra attempts are refused and repeated guessing is rate-limited." },
  { icon: FileSearch, title: "Admin actions are logged", body: "Revocations, refunds and licence changes are written to an append-only audit log." },
  { icon: Bell, title: "Expiry reminders", body: "You are emailed before a licence runs out, so protection never lapses without warning." },
  { icon: ServerCog, title: "Secure sessions", body: "Sign-in uses HTTP-only cookies and hashed passwords, so scripts on a page can't read your session." },
];

export const WHY = [
  { title: "Built for one job each", body: "Each product does a defined piece of security well, instead of an unfocused suite you have to configure for weeks." },
  { title: "Explanations, not just alerts", body: "Findings come with a plain-language description of the risk and the next step, so non-specialists can act." },
  { title: "Buy once, activate in minutes", body: "Pay securely, receive your key by email, enter it on the activation page and you're protected." },
];

export const FAQS = [
  { q: "How do I receive my activation key?", a: "After your payment is confirmed by the payment provider, we email the key to the address on your account. Reaching the payment success page alone never issues a key." },
  { q: "How many devices can I use with one licence?", a: "Each product sets its own device limit, shown on the product page. You can see and manage your devices from your dashboard." },
  { q: "What happens when my licence expires?", a: "We email you before the expiry date. You can renew from your dashboard; an expired licence stops activating new devices until it is renewed." },
  { q: "Which payment methods and currencies do you accept?", a: "Payments are handled by Stripe Checkout, with PayPal available as an additional option. Prices are in US dollars, with other currencies added per product." },
  { q: "Can I get a refund?", a: "Yes, within the window described in our Refund Policy. Approved refunds are returned to the original payment method and the licence is revoked." },
  { q: "I lost my activation key. What now?", a: "Sign in and open your dashboard: your active licences and their keys are listed there. The receipt email we sent after payment also contains it." },
  { q: "Is my payment information stored by Cyantra?", a: "No. Card details are entered on the payment provider's page and never touch our servers." },
];

/** Genuine customer testimonials only. Add entries here once real customers have agreed to be quoted. */
export interface Testimonial { quote: string; name: string; role: string }
export const TESTIMONIALS: Testimonial[] = [];
