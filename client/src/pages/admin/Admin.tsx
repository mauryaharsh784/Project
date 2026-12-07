
import { useState, type ReactNode } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useLoad } from "@/hooks/useLoad";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useToast } from "@/context/ToastContext";
import { api, toApiFailure } from "@/lib/api";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/States";
import {
  CopyButton,
  Pager,
  Pill,
  TableWrap,
  Td,
  Th,
  stateTone,
} from "@/components/ui/Bits";
import { cn } from "@/lib/cn";

const TABS = [
  ["/admin", "Overview"],
  ["/admin/orders", "Orders"],
  ["/admin/licenses", "Licences"],
  ["/admin/products", "Products & pricing"],
  ["/admin/downloads", "Downloads"],
] as const;

export function AdminLayout() {
  useDocumentTitle("Admin");

  return (
    <div className="container-page pb-16 pt-10">
      <h1 className="text-3xl font-semibold">Admin</h1>

      <nav
        aria-label="Admin sections"
        className="mt-6 flex gap-1 overflow-x-auto border-b border-white/10 pb-px"
      >
        {TABS.map(([to, label]) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/admin"}
            className={({ isActive }) =>
              cn(
                "whitespace-nowrap rounded-t-lg px-4 py-2.5 text-sm font-medium",
                isActive
                  ? "bg-white/[0.08] text-ink"
                  : "text-ink-muted hover:text-ink"
              )
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-8">
        <Outlet />
      </div>
    </div>
  );
}

function State({
  loading,
  error,
  reload,
  children,
}: {
  loading: boolean;
  error: string;
  reload: () => void;
  children: ReactNode;
}) {
  if (loading) {
    return (
      <div role="status" aria-label="Loading">
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={reload} />;
  }

  return <>{children}</>;
}

/* ------------------------------ Overview ------------------------------ */

export function AdminOverview() {
  const { data, loading, error, reload } = useLoad(() =>
    api.get<Record<string, any>>("/admin/stats").then((r) => r.data)
  );

  const cards: [string, ReactNode][] = data
    ? [
        ["Paid orders", data.paidOrders],
        [
          "Revenue",
          data.revenue.length
            ? data.revenue
                .map((r: any) =>
                  formatMoney(r.total, r._id ?? r.currency)
                )
                .join(" · ")
            : "—",
        ],
        ["Active licences", data.activeLicenses],
        ["Expiring in 30 days", data.expiringIn30Days],
        ["Downloads (30 d)", data.downloads30d],
        ["Receipt emails failed", data.receiptEmailFailures],
        ["Unpaid checkouts (30 d)", data.pendingCheckouts30d],
      ]
    : [];

  return (
    <State loading={loading} error={error} reload={reload}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([k, v]) => (
          <div key={k} className="glass p-5">
            <p className="text-sm text-ink-muted">{k}</p>
            <p className="mt-2 font-display text-2xl font-semibold">
              {v}
            </p>
          </div>
        ))}
      </div>
    </State>
  );
}

/* ------------------------------- Orders ------------------------------- */

interface AdminOrder {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  currency: string;
  createdAt: string;
  customer?: { name: string; email: string };
  product?: string;
  duration?: string;
  transactionId?: string;
  paymentStatus: string;
  receiptEmail?: string;
  receiptError?: string;
  failureReason?: string;
}

export function AdminOrders() {
  const { toast } = useToast();

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");

  const { data, loading, error, reload } = useLoad(
    () =>
      api
        .get<{
          orders: AdminOrder[];
          total: number;
          limit: number;
        }>("/admin/orders", {
          params: {
            page,
            status: status || undefined,
            q: applied || undefined,
          },
        })
        .then((r) => r.data),
    [page, status, applied]
  );

  async function resend(id: string) {
    try {
      await api.post(`/admin/orders/${id}/resend-receipt`, {});
      toast("Receipt email sent.", "success");
      reload();
    } catch (e) {
      toast(toApiFailure(e).message, "error");
    }
  }

  return (
    <div>
      <form
        className="mb-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setApplied(q);
        }}
      >
        <div className="w-60">
          <Input
            label="Search order, name or email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <div className="w-44">
          <Select
            label="Status"
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="">All</option>
            {[
              "pending",
              "paid",
              "failed",
              "cancelled",
              "refunded",
              "partially_refunded",
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </div>

        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      <State loading={loading} error={error} reload={reload}>
        <TableWrap>
          <thead>
            <tr>
              <Th>Order</Th>
              <Th>Customer</Th>
              <Th>Product</Th>
              <Th>Duration</Th>
              <Th>Amount</Th>
              <Th>Payment</Th>
              <Th>Transaction</Th>
              <Th>Date</Th>
              <Th>Email</Th>
            </tr>
          </thead>

          <tbody>
            {data?.orders.map((o) => (
              <tr key={o.id}>
                <Td className="font-medium">{o.orderNumber}</Td>

                <Td>
                  {o.customer?.name}
                  <br />
                  <span className="text-xs text-ink-faint">
                    {o.customer?.email}
                  </span>
                </Td>

                <Td>{o.product}</Td>
                <Td>{o.duration ?? "—"}</Td>
                <Td>{formatMoney(o.total, o.currency)}</Td>

                <Td>
                  <Pill tone={stateTone(o.status)}>
                    {o.paymentStatus === "succeeded"
                      ? "paid"
                      : o.paymentStatus}
                  </Pill>

                  {o.failureReason && (
                    <p className="mt-1 text-xs text-danger">
                      {o.failureReason}
                    </p>
                  )}
                </Td>

                <Td className="break-all font-mono text-xs">
                  {o.transactionId ?? "—"}
                </Td>

                <Td>{formatDateTime(o.createdAt)}</Td>

                <Td>
                  {o.status === "paid" ? (
                    <>
                      <Pill tone={stateTone(o.receiptEmail ?? "")}>
                        {o.receiptEmail}
                      </Pill>

                      <button
                        type="button"
                        onClick={() => resend(o.id)}
                        className="mt-1 block text-xs text-cyan-glow hover:underline"
                      >
                        Resend
                      </button>

                      {o.receiptError && (
                        <p className="mt-1 max-w-[12rem] text-xs text-danger">
                          {o.receiptError}
                        </p>
                      )}
                    </>
                  ) : (
                    "—"
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>

        {data && (
          <Pager
            page={page}
            limit={data.limit}
            total={data.total}
            onPage={setPage}
          />
        )}
      </State>
    </div>
  );
}

/* ------------------------------ Licences ------------------------------ */

interface AdminLicense {
  id: string;
  maskedKey: string;
  state: string;
  customer?: { name: string; email: string };
  product?: string;
  order?: string;
  durationMonths?: number;
  startsAt?: string;
  expiresAt: string;
  transactionId?: string;
  activationCount: number;
  activationLimit: number;
}

function LicenseDetail({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { toast } = useToast();

  const { data, loading, error, reload } = useLoad(
    () =>
      api
        .get<{
          license: any;
          activations: any[];
          downloads: any[];
        }>(`/admin/licenses/${id}`)
        .then((r) => r.data),
    [id]
  );

  const [months, setMonths] = useState("1");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmExtend, setConfirmExtend] = useState(false);

  async function act(
    path: string,
    body: object,
    ok: string
  ): Promise<boolean> {
    setBusy(true);

    try {
      await api.post(`/admin/licenses/${id}/${path}`, body);

      toast(ok, "success");
      reload();
      onChanged();

      return true;
    } catch (e) {
      toast(toApiFailure(e).message, "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function confirmExtension() {
    const success = await act(
      "extend",
      { months: Number(months) },
      "Licence extended successfully."
    );

    if (success) {
      setConfirmExtend(false);
    }
  }

  const l = data?.license;

  return (
    <>
      {/* Licence details modal */}
      <div
        className="fixed inset-0 z-[80] grid place-items-center bg-abyss/80 p-4 backdrop-blur-sm"
        onMouseDown={(e) =>
          e.target === e.currentTarget && onClose()
        }
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Licence details"
          className="glass max-h-[92vh] w-full max-w-3xl overflow-y-auto bg-navy-800/95 p-6 sm:p-8"
        >
          <div className="flex items-start justify-between">
            <h2 className="text-xl font-semibold">
              Licence details
            </h2>

            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
            >
              Close
            </Button>
          </div>

          <State
            loading={loading}
            error={error}
            reload={reload}
          >
            {l && (
              <>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <code className="rounded-lg border border-cyan-glow/40 bg-abyss px-3 py-2 font-mono text-cyan-glow">
                    {l.key ?? "—"}
                  </code>

                  {l.key && <CopyButton value={l.key} />}

                  <Pill tone={stateTone(l.state)}>
                    {l.state}
                  </Pill>
                </div>

                <dl className="mt-5 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                  {(
                    [
                      [
                        "Customer",
                        `${l.user?.name} <${l.user?.email}>`,
                      ],
                      ["Product", l.product?.name],
                      ["Order", l.order?.orderNumber],
                      ["Transaction", l.paymentTransactionId],
                      [
                        "Duration",
                        `${l.durationMonths ?? "?"} months`,
                      ],
                      ["Activated", formatDateTime(l.startsAt)],
                      ["Expires", formatDateTime(l.expiresAt)],
                      [
                        "Renewals / extensions",
                        String(l.renewalCount ?? 0),
                      ],
                      [
                        "Devices",
                        `${l.activationCount}/${l.activationLimit}`,
                      ],
                      ...(l.revokedReason
                        ? [["Revoked because", l.revokedReason]]
                        : []),
                    ] as [string, string][]
                  ).map(([k, v]) => (
                    <div
                      key={k}
                      className="flex justify-between gap-3 border-b border-white/5 py-1.5"
                    >
                      <dt className="text-ink-muted">{k}</dt>
                      <dd className="break-all text-right">
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-6 grid gap-6 sm:grid-cols-2">
                  {l.state !== "revoked" ? (
                    <>
                      {/* Extend validity */}
                      <div>
                        <h3 className="mb-2 text-sm font-semibold">
                          Extend validity
                        </h3>

                        <div className="flex items-end gap-2">
                          <div className="w-32">
                            <Select
                              label="Add"
                              value={months}
                              onChange={(e) =>
                                setMonths(e.target.value)
                              }
                            >
                              {[1, 3, 6, 12, 24].map((m) => (
                                <option key={m} value={m}>
                                  {m} month{m > 1 ? "s" : ""}
                                </option>
                              ))}
                            </Select>
                          </div>

                          <Button
                            onClick={() =>
                              setConfirmExtend(true)
                            }
                            disabled={busy}
                          >
                            Extend
                          </Button>
                        </div>
                      </div>

                      {/* Revoke */}
                      <div>
                        <h3 className="mb-2 text-sm font-semibold">
                          Revoke
                        </h3>

                        <div className="flex items-end gap-2">
                          <div className="flex-1">
                            <Input
                              label="Reason"
                              value={reason}
                              onChange={(e) =>
                                setReason(e.target.value)
                              }
                            />
                          </div>

                          <Button
                            variant="secondary"
                            disabled={
                              reason.trim().length < 3 || busy
                            }
                            onClick={() =>
                              act(
                                "revoke",
                                { reason },
                                "Licence revoked."
                              )
                            }
                            loading={busy}
                          >
                            Revoke
                          </Button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div>
                      <Button
                        onClick={() =>
                          act(
                            "reinstate",
                            {},
                            "Licence reinstated."
                          )
                        }
                        loading={busy}
                      >
                        Reinstate licence
                      </Button>
                    </div>
                  )}
                </div>

                {/* Download history */}
                <h3 className="mb-2 mt-8 text-sm font-semibold">
                  Download history
                </h3>

                {data!.downloads.length ? (
                  <TableWrap>
                    <thead>
                      <tr>
                        <Th>When</Th>
                        <Th>Version</Th>
                        <Th>File</Th>
                        <Th>Result</Th>
                        <Th>IP</Th>
                      </tr>
                    </thead>

                    <tbody>
                      {data!.downloads.map((d: any) => (
                        <tr key={d._id}>
                          <Td>{formatDateTime(d.createdAt)}</Td>
                          <Td>{d.version}</Td>
                          <Td>{d.fileName}</Td>
                          <Td>
                            <Pill tone={stateTone(d.outcome)}>
                              {d.outcome}
                            </Pill>
                          </Td>
                          <Td>{d.ip}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                ) : (
                  <p className="text-sm text-ink-muted">
                    No downloads yet.
                  </p>
                )}

                {/* Activated devices */}
                <h3 className="mb-2 mt-6 text-sm font-semibold">
                  Activated devices
                </h3>

                {data!.activations.length ? (
                  <ul className="space-y-1 text-sm">
                    {data!.activations.map((a: any) => (
                      <li key={a._id}>
                        {a.deviceName} · {a.platform ?? "?"} ·{" "}
                        <Pill tone={stateTone(a.status)}>
                          {a.status}
                        </Pill>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-muted">
                    No devices activated yet.
                  </p>
                )}
              </>
            )}
          </State>
        </div>
      </div>

      {/* Small extension confirmation popup */}
      {confirmExtend && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/65 p-4 backdrop-blur-sm">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="extend-confirm-title"
            className="w-full max-w-sm rounded-xl border border-white/10 bg-navy-800 p-5 shadow-2xl"
          >
            <h3
              id="extend-confirm-title"
              className="text-base font-semibold text-ink"
            >
              Confirm Extension
            </h3>

            <p className="mt-2 text-sm leading-6 text-ink-muted">
              Are you sure you want to extend this licence validity?
            </p>

            <div className="mt-3 rounded-lg bg-white/[0.05] p-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-ink-muted">
                  Current duration
                </span>

                <span>
                  {l?.durationMonths ?? "?"} months
                </span>
              </div>

              <div className="mt-2 flex justify-between gap-3">
                <span className="text-ink-muted">
                  Additional validity
                </span>

                <span className="font-semibold text-cyan-glow">
                  +{months} month{Number(months) > 1 ? "s" : ""}
                </span>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => setConfirmExtend(false)}
              >
                Cancel
              </Button>

              <Button
                size="sm"
                onClick={confirmExtension}
                loading={busy}
                disabled={busy}
              >
                Yes, Extend
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function AdminLicenses() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const { data, loading, error, reload } = useLoad(
    () =>
      api
        .get<{
          licenses: AdminLicense[];
          total: number;
          limit: number;
        }>("/admin/licenses", {
          params: {
            page,
            status: status || undefined,
            q: applied || undefined,
          },
        })
        .then((r) => r.data),
    [page, status, applied]
  );

  return (
    <div>
      <form
        className="mb-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setApplied(q);
        }}
      >
        <div className="w-60">
          <Input
            label="Search name, email, key ending, transaction"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <div className="w-44">
          <Select
            label="Status"
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="">All</option>
            <option>active</option>
            <option>expired</option>
            <option>revoked</option>
          </Select>
        </div>

        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      <State loading={loading} error={error} reload={reload}>
        <TableWrap>
          <thead>
            <tr>
              <Th>Code</Th>
              <Th>Customer</Th>
              <Th>Product</Th>
              <Th>Term</Th>
              <Th>Activated</Th>
              <Th>Expires</Th>
              <Th>Status</Th>
              <Th />
            </tr>
          </thead>

          <tbody>
            {data?.licenses.map((l) => (
              <tr key={l.id}>
                <Td className="font-mono text-xs">
                  {l.maskedKey}
                </Td>

                <Td>
                  {l.customer?.name}
                  <br />
                  <span className="text-xs text-ink-faint">
                    {l.customer?.email}
                  </span>
                </Td>

                <Td>{l.product}</Td>

                <Td>
                  {l.durationMonths
                    ? `${l.durationMonths} mo`
                    : "—"}
                </Td>

                <Td>{formatDate(l.startsAt)}</Td>
                <Td>{formatDate(l.expiresAt)}</Td>

                <Td>
                  <Pill tone={stateTone(l.state)}>
                    {l.state}
                  </Pill>
                </Td>

                <Td>
                  <button
                    type="button"
                    onClick={() => setOpen(l.id)}
                    className="text-cyan-glow hover:underline"
                  >
                    Manage
                  </button>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>

        {data && (
          <Pager
            page={page}
            limit={data.limit}
            total={data.total}
            onPage={setPage}
          />
        )}
      </State>

      {open && (
        <LicenseDetail
          id={open}
          onClose={() => setOpen(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
}

/* ------------------------------ Downloads ------------------------------ */

export function AdminDownloads() {
  const [page, setPage] = useState(1);

  const { data, loading, error, reload } = useLoad(
    () =>
      api
        .get<{
          downloads: any[];
          total: number;
          limit: number;
        }>("/admin/downloads", {
          params: { page },
        })
        .then((r) => r.data),
    [page]
  );

  return (
    <State loading={loading} error={error} reload={reload}>
      <TableWrap>
        <thead>
          <tr>
            <Th>When</Th>
            <Th>Customer</Th>
            <Th>Product</Th>
            <Th>Version</Th>
            <Th>Result</Th>
            <Th>IP</Th>
          </tr>
        </thead>

        <tbody>
          {data?.downloads.map((d) => (
            <tr key={d._id}>
              <Td>{formatDateTime(d.createdAt)}</Td>

              <Td>
                {d.user?.name}
                <br />
                <span className="text-xs text-ink-faint">
                  {d.user?.email}
                </span>
              </Td>

              <Td>{d.product?.name}</Td>
              <Td>{d.version}</Td>

              <Td>
                <Pill tone={stateTone(d.outcome)}>
                  {d.outcome}
                </Pill>
              </Td>

              <Td>{d.ip}</Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>

      {data && (
        <Pager
          page={page}
          limit={data.limit}
          total={data.total}
          onPage={setPage}
        />
      )}
    </State>
  );
}
