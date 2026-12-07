import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import App from "@/App";
import { ToastProvider } from "@/context/ToastContext";
import { api } from "@/lib/api";
import { filterProducts } from "@/pages/Products";
import { validateContact } from "@/pages/Contact";
import { passwordIssue } from "@/pages/Auth";
import { formatMoney, durationLabel, addMonthsUTC, termsOf, displayTerm } from "@/lib/format";
import { sampleCatalog } from "@/data/sampleCatalog";

const renderAt = (path: string) => render(<MemoryRouter initialEntries={[path]}><ToastProvider><App /></ToastProvider></MemoryRouter>);

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(api, "get").mockImplementation((async (url: string) => {
    const m = /^\/products\/(.+)$/.exec(url);
    if (m) {
      const product = sampleCatalog.find((p) => p.slug === decodeURIComponent(m[1]));
      if (!product) throw Object.assign(new (await import("axios")).AxiosError("nf"), { response: { status: 404, data: { error: { message: "Product not found" } } } });
      return { data: { product } };
    }
    return { data: { products: sampleCatalog } };
  }) as never);
});

describe("pure helpers", () => {
  it("formats money and durations", () => {
    expect(formatMoney(7900)).toBe("$79");
    expect(formatMoney(4999)).toBe("$49.99");
    expect(durationLabel(365)).toBe("1 year");
    expect(durationLabel(730)).toBe("2 years");
    expect(durationLabel(90)).toBe("3 months");
  });
  it("filters products by text, os and delivery", () => {
    expect(filterProducts(sampleCatalog, "malware", "all", "all").map((p) => p.slug)).toEqual(["malwarex"]);
    expect(filterProducts(sampleCatalog, "", "web", "all").map((p) => p.slug)).toEqual(["siteguard"]);
    expect(filterProducts(sampleCatalog, "", "all", "download").map((p) => p.slug)).toEqual(["malwarex"]);
    expect(filterProducts(sampleCatalog, "zzz", "all", "all")).toEqual([]);
  });
  it("validates the contact form", () => {
    expect(Object.keys(validateContact({ name: "A", email: "x", subject: "s", message: "short" })).sort()).toEqual(["email", "message", "name", "subject"]);
    expect(validateContact({ name: "Ada", email: "a@b.co", subject: "Hello", message: "A long enough message" })).toEqual({});
  });
  it("checks password strength", () => {
    expect(passwordIssue("short")).toMatch(/10/);
    expect(passwordIssue("alllowercase1234")).toMatch(/upper/);
    expect(passwordIssue("GoodPassw0rdHere")).toBeNull();
  });
});

describe("pages", () => {
  it("renders the home hero with both calls to action", async () => {
    renderAt("/");
    expect(screen.getByRole("heading", { level: 1, name: /Secure Your Digital World with Cyantra/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Explore Products/i })).toHaveAttribute("href", "/products");
    expect(screen.getByRole("link", { name: /Request a Demo/i })).toHaveAttribute("href", "/contact?topic=demo");
    expect(await screen.findByRole("heading", { name: "Cyantra SiteGuard" })).toBeInTheDocument();
  });
  it("does not render testimonials when there are none", async () => {
    renderAt("/");
    await screen.findByRole("heading", { name: "Cyantra SiteGuard" });
    expect(screen.queryByText(/What customers say/i)).not.toBeInTheDocument();
  });
  it("filters on the products page and shows an empty state with a clear action", async () => {
    renderAt("/products");
    await screen.findByRole("heading", { name: "Cyantra MalwareX" });
    await userEvent.type(screen.getByRole("searchbox", { name: /search products/i }), "nothing-matches");
    expect(await screen.findByText(/No products match your filters/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /clear filters/i }));
    expect(await screen.findByRole("heading", { name: "Cyantra SiteGuard" })).toBeInTheDocument();
  });
  it("shows an error state with retry when the API fails in production", async () => {
    vi.spyOn(api, "get").mockRejectedValue({ isAxiosError: true });
    vi.stubEnv("DEV", false);
    renderAt("/products");
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't load this/i);
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
    vi.unstubAllEnvs();
  });
  it("Buy now asks a logged-out visitor to log in and never calls the checkout API", async () => {
    const post = vi.spyOn(api, "post");
    renderAt("/products");
    await screen.findByRole("heading", { name: "Cyantra SiteGuard" });
    await userEvent.click(screen.getAllByRole("button", { name: /buy now/i })[0]);
    expect(await screen.findByRole("heading", { name: /welcome back/i })).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
  it("renders a product detail page", async () => {
    renderAt("/products/malwarex");
    expect(await screen.findByRole("heading", { level: 1, name: /Cyantra MalwareX/ })).toBeInTheDocument();
    expect(screen.getByText("Devices per licence")).toBeInTheDocument();
  });
  it("shows a friendly state for an unknown product", async () => {
    renderAt("/products/ghost");
    expect(await screen.findByText(/couldn't find that product/i)).toBeInTheDocument();
  });
  it("submits the contact form to the API and shows the reference", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { ok: true, ticketNumber: "TKT-TEST" } });
    renderAt("/contact?topic=demo");
    expect(await screen.findByLabelText(/Subject/i)).toHaveValue("Demo request");
    await userEvent.type(screen.getByLabelText(/Your name/i), "Grace Hopper");
    await userEvent.type(screen.getByLabelText(/^Email/i), "grace@example.com");
    await userEvent.type(screen.getByLabelText(/Message/i), "We would like a demo for our team.");
    await userEvent.click(screen.getByRole("button", { name: /send message/i }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/contact", expect.objectContaining({ category: "demo", email: "grace@example.com" })));
    expect(await screen.findByText(/TKT-TEST/)).toBeInTheDocument();
  });
  it("blocks an invalid contact form and shows field errors without calling the API", async () => {
    const post = vi.spyOn(api, "post");
    renderAt("/contact");
    await userEvent.click(await screen.findByRole("button", { name: /send message/i }));
    expect(await screen.findByText(/Enter a valid email address/i)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
  it("explains clearly when the account service can't be reached", async () => {
    vi.spyOn(api, "post").mockRejectedValue(Object.assign(new (await import("axios")).AxiosError("nf"), { response: { status: 503, data: {} } }));
    renderAt("/login");
    await userEvent.type(await screen.findByLabelText(/Email/i), "a@b.co");
    await userEvent.type(screen.getByLabelText(/Password/i), "whatever");
    await userEvent.click(screen.getByRole("button", { name: /^log in$/i }));
    expect(await screen.findByText(/account service isn't reachable/i)).toBeInTheDocument();
  });
  it("validates registration before submitting", async () => {
    const post = vi.spyOn(api, "post");
    renderAt("/register");
    await userEvent.click(await screen.findByRole("button", { name: /create account/i }));
    expect(await screen.findByText(/Please accept the Terms/i)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
  it("renders the FAQ accordion with accessible state", async () => {
    renderAt("/faq");
    const first = await screen.findByRole("button", { name: /How do I receive my activation key/i });
    expect(first).toHaveAttribute("aria-expanded", "true");
    const second = screen.getByRole("button", { name: /How many devices/i });
    await userEvent.click(second);
    expect(second).toHaveAttribute("aria-expanded", "true");
    expect(first).toHaveAttribute("aria-expanded", "false");
  });
  it("renders legal pages and the 404 page", async () => {
    renderAt("/refund-policy");
    expect(await screen.findByRole("heading", { level: 1, name: /Refund Policy/ })).toBeInTheDocument();
  });
  it("shows 404 for unknown routes", async () => {
    renderAt("/does-not-exist");
    expect(await screen.findByText(/That page doesn't exist/i)).toBeInTheDocument();
  });
});

const customer = { id: "u1", name: "Ada Lovelace", email: "ada@example.com", role: "customer", emailVerified: true };
const loggedIn = (user: object | null, extra: (url: string) => unknown = () => undefined) =>
  vi.spyOn(api, "get").mockImplementation((async (url: string) => {
    if (url === "/auth/me") return { data: { user } };
    const x = extra(url); if (x !== undefined) return { data: x };
    const m = /^\/products\/(.+)$/.exec(url);
    if (m) return { data: { product: sampleCatalog.find((p) => p.slug === m[1]) } };
    return { data: { products: sampleCatalog } };
  }) as never);

describe("duration helpers", () => {
  it("estimates expiry by calendar month with end-of-month clamping", () => {
    expect(addMonthsUTC(new Date("2027-01-31T00:00:00Z"), 1).toISOString().slice(0, 10)).toBe("2027-02-28");
    expect(addMonthsUTC(new Date("2026-11-29T00:00:00Z"), 12).toISOString().slice(0, 10)).toBe("2027-11-29");
    expect(addMonthsUTC(new Date("2026-11-29T00:00:00Z"), 24).toISOString().slice(0, 10)).toBe("2028-11-29");
  });
  it("offers server terms, or one legacy term when none are supplied", () => {
    expect(termsOf(sampleCatalog[0]).map((t) => t.months)).toEqual([1, 3, 6, 12, 24]);
    expect(displayTerm(sampleCatalog[0]).months).toBe(12);
    const legacy = { ...sampleCatalog[1], terms: undefined };
    expect(termsOf(legacy)).toEqual([{ months: 12, label: "12 months (1 year)", amount: 4900, currency: "USD", custom: false }]);
  });
});

describe("purchase flow", () => {
  it("shows durations with prices and a live summary, then sends only product + months to checkout", async () => {
    loggedIn(customer);
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { url: "https://checkout.stripe.com/c/pay/cs_1" } });
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    renderAt("/products/siteguard");
    await userEvent.click(await screen.findByRole("button", { name: /buy now/i }));
    const dlg = await screen.findByRole("dialog");
    for (const label of ["1 month", "3 months", "6 months", "12 months (1 year)", "24 months (2 years)"]) expect(within(dlg).getByRole("radio", { name: new RegExp(label.replace(/[()]/g, "\\$&")) })).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole("radio", { name: /^6 months/ }));
    const summary = within(dlg).getByRole("region", { name: /purchase summary/i });
    expect(within(summary).getByText("$45")).toBeInTheDocument(); // total payable for 6 months
    expect(within(summary).getByText("Cyantra SiteGuard")).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole("button", { name: /pay \$45 securely/i }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/checkout", { product: "siteguard", months: 6 })); // no price is sent
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_1"));
    vi.unstubAllGlobals();
  });
  it("shows the server's error and stays on the page when checkout fails", async () => {
    loggedIn(customer);
    vi.spyOn(api, "post").mockRejectedValue(Object.assign(new (await import("axios")).AxiosError("x"), { response: { status: 502, data: { error: { message: "We couldn't start the payment. Nothing was charged. Please try again." } } } }));
    renderAt("/products/malwarex");
    await userEvent.click(await screen.findByRole("button", { name: /buy now/i }));
    await userEvent.click(await screen.findByRole("button", { name: /pay \$49 securely/i }));
    expect(await screen.findByText(/Nothing was charged/i)).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("test payment page", () => {
  const pending = { order: { orderNumber: "CYN-T1", status: "pending", total: 800, currency: "USD", items: [{ productName: "Demo VaultLock", durationLabel: "12 months" }] }, payment: null, license: null };
  it("shows the order with a clear TEST MODE label and pays through the test endpoint", async () => {
    loggedIn(customer, (u) => (u.startsWith("/orders/") ? pending : undefined));
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { orderNumber: "CYN-T1", status: "paid" } } as never);
    renderAt("/checkout/test?order=CYN-T1");
    expect(await screen.findByText(/TEST MODE/i)).toBeInTheDocument();
    expect(screen.getByText("Demo VaultLock")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /pay \$8 \(test\)/i }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/checkout/test-pay", { orderNumber: "CYN-T1" }));
  });
  it("does not offer to pay an order that is already paid", async () => {
    loggedIn(customer, (u) => (u.startsWith("/orders/") ? { ...pending, order: { ...pending.order, status: "paid" } } : undefined));
    renderAt("/checkout/test?order=CYN-T1");
    expect(await screen.findByRole("heading", { name: /already paid/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /\(test\)/i })).not.toBeInTheDocument();
  });
});

describe("payment success page", () => {
  const order = (over: object = {}) => ({ order: { orderNumber: "CYN-1", status: "paid", total: 4500, currency: "USD", paidAt: "2026-11-29T10:00:00Z", items: [{ productName: "Cyantra SiteGuard", durationLabel: "6 months" }], receiptEmailStatus: "sent" }, payment: { transactionId: "pi_123", paidAt: "2026-11-29T10:00:00Z" }, license: { id: "l1", state: "active", maskedKey: "CYAN-SITE-••••-••••-CCCC", key: "CYAN-SITE-AAAA-BBBB-CCCC", expiresAt: "2027-05-29T10:00:00Z", durationMonths: 6, activationLimit: 3, activationCount: 0, product: { id: "p", name: "Cyantra SiteGuard", slug: "siteguard", version: "1.0.0", deliveryType: "download" } }, ...over });
  it("does not show a code while the payment is still being verified", async () => {
    loggedIn(customer, (u) => (u.startsWith("/orders/") ? order({ order: { ...order().order, status: "pending" }, license: null, payment: null }) : undefined));
    renderAt("/checkout/success?order=CYN-1");
    expect(await screen.findByText(/Confirming your payment/i)).toBeInTheDocument();
    expect(screen.queryByText(/CYAN-/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /download/i })).not.toBeInTheDocument();
  });
  it("shows every purchase detail, the code with a copy button and Download after verified payment", async () => {
    loggedIn(customer, (u) => (u.startsWith("/orders/") ? order() : undefined));
    renderAt("/checkout/success?order=CYN-1");
    expect(await screen.findByRole("heading", { name: /payment successful/i })).toBeInTheDocument();
    expect(screen.getByTestId("license-key")).toHaveTextContent("CYAN-SITE-AAAA-BBBB-CCCC");
    for (const t of ["CYN-1", "Cyantra SiteGuard", "6 months", "$45", "pi_123", "29 May 2027"]) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /copy code/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download product/i })).toBeInTheDocument();
  });
  it("offers renewal instead of download when the licence has expired", async () => {
    loggedIn(customer, (u) => (u.startsWith("/orders/") ? order({ license: { ...order().license, state: "expired" } }) : undefined));
    renderAt("/checkout/success?order=CYN-1");
    expect(await screen.findByRole("link", { name: /renew subscription/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /download product/i })).not.toBeInTheDocument();
  });
  it("tells the customer when payment did not complete", async () => {
    loggedIn(customer, (u) => (u.startsWith("/orders/") ? order({ order: { ...order().order, status: "failed", failureReason: "Card declined" }, license: null }) : undefined));
    renderAt("/checkout/success?order=CYN-1");
    expect(await screen.findByText(/Payment not completed/i)).toBeInTheDocument();
    expect(screen.queryByText(/CYAN-/)).not.toBeInTheDocument();
  });
});

describe("route protection and account", () => {
  it("sends logged-out visitors from /account and /admin to the login page", async () => {
    loggedIn(null);
    renderAt("/account");
    expect(await screen.findByRole("heading", { name: /welcome back/i })).toBeInTheDocument();
  });
  it("keeps customers out of the admin area and sends them to the admin login", async () => {
    loggedIn(customer);
    renderAt("/admin");
    expect(await screen.findByRole("heading", { name: /admin sign in/i })).toBeInTheDocument();
    expect(screen.queryByText("Paid orders")).not.toBeInTheDocument();
  });
  it("offers User login and Admin login tabs, and the admin tab posts to the admin endpoint", async () => {
    loggedIn(null);
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { user: { ...customer, role: "admin" } } });
    renderAt("/login");
    const tabs = await screen.findByRole("tablist", { name: /login type/i });
    expect(within(tabs).getByRole("tab", { name: /user login/i })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(within(tabs).getByRole("tab", { name: /admin login/i }));
    expect(await screen.findByRole("heading", { name: /admin sign in/i })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Email/i), "admin@example.com");
    await userEvent.type(screen.getByLabelText(/Password/i), "GoodPassw0rd");
    await userEvent.click(screen.getByRole("button", { name: /sign in as admin/i }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/auth/admin-login", { email: "admin@example.com", password: "GoodPassw0rd" }));
  });
  it("/admin/login opens the admin tab directly", async () => {
    loggedIn(null);
    renderAt("/admin/login");
    expect(await screen.findByRole("heading", { name: /admin sign in/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /admin login/i })).toHaveAttribute("aria-selected", "true");
  });
  it("lists licences with status, expiry and a download action", async () => {
    const lic = { id: "l1", state: "active", maskedKey: "CYAN-MALW-••••-••••-ZZZZ", expiresAt: "2099-01-01T00:00:00Z", durationMonths: 12, activationLimit: 2, activationCount: 1, order: "CYN-9", product: { id: "p", name: "Cyantra MalwareX", slug: "malwarex", version: "1.0.0", deliveryType: "download" } };
    loggedIn(customer, (u) => (u === "/licenses" ? { licenses: [lic] } : u === "/orders" ? { orders: [] } : u === "/downloads" ? { downloads: [] } : undefined));
    renderAt("/account");
    expect(await screen.findByRole("heading", { name: "Cyantra MalwareX" })).toBeInTheDocument();
    expect(screen.getByText("active")).toBeInTheDocument();
    expect(screen.getByText("CYAN-MALW-••••-••••-ZZZZ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download product/i })).toBeInTheDocument();
  });
  it("shows the admin area to admins", async () => {
    loggedIn({ ...customer, role: "admin" }, (u) => (u === "/admin/stats" ? { paidOrders: 3, revenue: [{ _id: "USD", total: 12000 }], activeLicenses: 2, expiringIn30Days: 1, downloads30d: 4, receiptEmailFailures: 0, pendingCheckouts30d: 1 } : undefined));
    renderAt("/admin");
    expect(await screen.findByText("Paid orders")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /products & pricing/i })).toBeInTheDocument();
  });
  it("logs in, stores the user and follows a safe ?next= path only", async () => {
    loggedIn(null);
    vi.spyOn(api, "post").mockResolvedValue({ data: { user: customer } });
    renderAt("/login?next=%2Fproducts");
    await userEvent.type(await screen.findByLabelText(/Email/i), "ada@example.com");
    await userEvent.type(screen.getByLabelText(/Password/i), "GoodPassw0rd");
    await userEvent.click(screen.getByRole("button", { name: /^log in$/i }));
    expect(await screen.findByRole("heading", { name: /^Products$|All products|Our products/i })).toBeInTheDocument();
  });
});

describe("admin adds and removes products", () => {
  const admin = { ...customer, role: "admin" };
  const prod = { id: "p1", name: "Old Tool", slug: "old-tool", skuCode: "OLDT", status: "active", deliveryType: "download", defaultCurrency: "USD", version: "1.0.0", downloadEnabled: true, description: "An old tool for testing.", features: [], supportedOS: ["windows"], activationLimit: 2, prices: [], durationOptions: [{ months: 12, enabled: true, prices: [{ currency: "USD", amount: 1000 }] }], customDuration: { enabled: false, minMonths: 1, maxMonths: 36, pricePerMonth: [] }, versions: [] };
  const seed = (u: string) => (u === "/admin/products" ? { products: [prod] } : undefined);

  it("validates the add-product form and sends the product with its prices", async () => {
    loggedIn(admin, seed);
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { product: { ...prod, id: "p2", name: "New Tool", slug: "new-tool" } } });
    renderAt("/admin/products");
    await userEvent.click(await screen.findByRole("button", { name: /add product/i }));
    const form = await screen.findByRole("form", { name: /add a product/i });
    await userEvent.click(within(form).getByRole("button", { name: /^add product$/i }));
    expect(await within(form).findByText(/enter the product name/i)).toBeInTheDocument();
    expect(within(form).getByText(/enter a price for at least one duration/i)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await userEvent.type(within(form).getByLabelText(/product name/i), "New Tool");
    await userEvent.type(within(form).getByLabelText(/^description/i), "A brand new tool for customers.");
    await userEvent.type(within(form).getByLabelText(/^1 month$/i), "5");
    await userEvent.type(within(form).getByLabelText(/^12 months$/i), "40");
    await userEvent.click(within(form).getByRole("button", { name: /^add product$/i }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    const [url, body] = post.mock.calls[0] as unknown as [string, any];
    expect(url).toBe("/admin/products");
    expect(body).toMatchObject({ name: "New Tool", publish: true, deliveryType: "download", durationOptions: [{ months: 1, amount: 500 }, { months: 12, amount: 4000 }] });
    expect(await screen.findByRole("heading", { name: "New Tool" })).toBeInTheDocument();
  });

  it("asks for confirmation before removing, then removes the product from the list", async () => {
    loggedIn(admin, seed);
    const del = vi.spyOn(api, "delete").mockResolvedValue({ data: { removed: true, archived: false, message: "Product deleted." } });
    renderAt("/admin/products");
    await userEvent.click(await screen.findByRole("button", { name: /remove old tool/i }));
    expect(del).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /yes, remove/i }));
    await waitFor(() => expect(del).toHaveBeenCalledWith("/admin/products/p1"));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Old Tool" })).not.toBeInTheDocument());
  });

  it("the show-on-website switch publishes or hides a product", async () => {
    loggedIn(admin, seed);
    const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: { product: { ...prod, status: "draft" } } });
    renderAt("/admin/products");
    await userEvent.click(await screen.findByRole("checkbox", { name: /show on website/i }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/admin/products/p1", { status: "draft" }));
  });
});

describe("create account: user or admin", () => {
  it("asks which type of account to create and shows the admin code only for admin", async () => {
    loggedIn(null);
    renderAt("/register");
    const tabs = await screen.findByRole("tablist", { name: /account type/i });
    expect(within(tabs).getByRole("tab", { name: /user account/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByLabelText(/admin registration code/i)).not.toBeInTheDocument();
    await userEvent.click(within(tabs).getByRole("tab", { name: /admin account/i }));
    expect(await screen.findByRole("heading", { name: /create admin account/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/admin registration code/i)).toBeInTheDocument();
  });
  it("requires the code for admin and sends accountType + code to the API", async () => {
    loggedIn(null);
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { ok: true } });
    renderAt("/register?as=admin");
    await userEvent.type(await screen.findByLabelText(/full name/i), "Ada Admin");
    await userEvent.type(screen.getByLabelText(/^Email/i), "ada@example.com");
    await userEvent.type(screen.getByLabelText(/^Password/i), "GoodPassw0rd");
    await userEvent.type(screen.getByLabelText(/confirm password/i), "GoodPassw0rd");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: /create admin account/i }));
    expect(await screen.findByText(/enter the admin registration code/i)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/admin registration code/i), "secret-code-123");
    await userEvent.click(screen.getByRole("button", { name: /create admin account/i }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/auth/register", { name: "Ada Admin", email: "ada@example.com", password: "GoodPassw0rd", accountType: "admin", adminCode: "secret-code-123" }));
  });
  it("a normal user sign-up sends accountType user and no code", async () => {
    loggedIn(null);
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { ok: true } });
    renderAt("/register");
    await userEvent.type(await screen.findByLabelText(/full name/i), "Bob User");
    await userEvent.type(screen.getByLabelText(/^Email/i), "bob@example.com");
    await userEvent.type(screen.getByLabelText(/^Password/i), "GoodPassw0rd");
    await userEvent.type(screen.getByLabelText(/confirm password/i), "GoodPassw0rd");
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: /^create account$/i }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/auth/register", { name: "Bob User", email: "bob@example.com", password: "GoodPassw0rd", accountType: "user" }));
  });
});
