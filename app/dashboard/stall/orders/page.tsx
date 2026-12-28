"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import { IssueInbox } from "@/components/issues/IssueInbox";
import { issueCall } from "@/components/issues/api";
import { OwnerThumb } from "@/components/stalls/OwnerThumb";
import { StallLoadState } from "@/components/stalls/StallDashboardShell";
import { ADMIN_ICON, AdminDropdown, type AdminOption } from "@/components/stalls/StallAdminMenu";
import {
  OrderThumb,
  PayoutTag,
  StageTag,
  orderBuyer,
  orderDate,
  orderRef,
  orderStage,
  orderTitle,
  orderTotal,
  payoutSending,
  type StallOrder,
} from "@/components/stalls/StallOrderUi";
import { StallConfirm, StallSheet } from "@/components/stalls/StallSheet";
import { useActiveStall, useStallSay } from "@/components/stalls/useActiveStall";
import { formatStallMoney } from "@/lib/stalls/currencies";
import { sellerShipHintCopy, type StallEarlyPayoutPolicy } from "@/lib/stalls/shipping";

type Tab = "all" | "to-ship" | "shipped" | "delivered" | "requests";
type Action = "ship" | "cancel" | "approve_withdrawal" | "refund_withdrawal";

const PAGE_SIZE = 10;

const PAYOUT_OPTIONS: AdminOption[] = [
  { value: "all", label: "All payouts" },
  { value: "held", label: "Held" },
  { value: "released", label: "Released" },
  { value: "frozen", label: "Frozen" },
  { value: "dispute_lost", label: "Lost dispute" },
];

const NO_HOLD_PAYOUT_OPTIONS = PAYOUT_OPTIONS.map((o) => (o.value === "held" ? { ...o, label: "Sending" } : o));

function payoutWord(status: string | null, noHold: boolean) {
  if (!status) return "No payout";
  if (payoutSending(status, noHold)) return "Sending";
  if (status === "dispute_lost") return "Lost dispute";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

// A payment the bank has returned must not be posted: the seller would lose the goods too.
const canShip = (o: StallOrder) =>
  o.payment_status === "paid" && o.fulfillment_status === "unfulfilled" && o.payout_status !== "dispute_lost";

/** Notes written by the payment system, not by the buyer. */
const SYSTEM_NOTE = /^(needs-admin|auto-refund failed|partial refund issued|stripe dispute)/i;

/** The line under the order summary. Bank and system notes are never shown in their raw wording. */
function problemLine(order: StallOrder) {
  if (order.payout_status === "dispute_lost") return "The buyer's bank returned this payment to them.";
  if (order.payout_status === "disputed") return "The buyer's bank is reviewing this payment.";
  const reason = order.problem_reason;
  if (!reason) return null;
  if (SYSTEM_NOTE.test(reason)) return "PixeoCommerce is checking this order.";
  if (reason.startsWith("PixeoCommerce ")) return `${reason}.`;
  return `Buyer reported a problem: ${reason}`;
}

function OrdersScreen() {
  const stall = useActiveStall();
  const say = useStallSay();
  const pathname = usePathname() ?? "/dashboard/stall/orders";
  const params = useSearchParams();
  const openId = params?.get("order") ?? null;

  const [orders, setOrders] = useState<StallOrder[] | null>(null);
  // This stall is paid as soon as the buyer pays.
  const [noHold, setNoHold] = useState(false);
  const [earlyPayout, setEarlyPayout] = useState<{ policy: StallEarlyPayoutPolicy; completedSales: number }>({
    policy: "automatic",
    completedSales: 0,
  });
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [payout, setPayout] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [openRequests, setOpenRequests] = useState(0);

  // Tracking panel
  const [shipOrder, setShipOrder] = useState<StallOrder | null>(null);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [carrier, setCarrier] = useState("");
  const [cancelling, setCancelling] = useState<StallOrder | null>(null);

  const load = useCallback(async () => {
    if (!stall.id) return;
    setLoadError("");
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-orders`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load orders.");
      setOrders(json.orders ?? []);
      setNoHold(json.noHold === true);
      if (json.earlyPayout) {
        setEarlyPayout({
          policy: json.earlyPayout.policy ?? "automatic",
          completedSales: Number(json.earlyPayout.completedSales ?? 0),
        });
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load orders.");
    }
  }, [stall.id]);

  useEffect(() => {
    void load();
  }, [load]);

  // How many refund requests wait for this stall, for the tab.
  useEffect(() => {
    if (!stall.id) return;
    issueCall<{ requests: unknown[] }>(`/api/dashboard/stores/${stall.id}/issues?open=1`)
      .then((j) => setOpenRequests(j.requests.length))
      .catch(() => setOpenRequests(0));
  }, [stall.id, tab]);

  async function runAction(orderId: string, action: Action, extra: Record<string, unknown> = {}) {
    if (!stall.id) return;
    setBusyId(orderId);
    setError("");
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, action, ...extra }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed.");
      setShipOrder(null);
      setTrackingNumber("");
      setCarrier("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  function startShip(o: StallOrder) {
    setError("");
    setShipOrder(o);
    setCarrier(o.shipping_service_name?.split("\u2014")[0]?.trim() || "");
    setTrackingNumber("");
  }

  const list = useMemo(() => orders ?? [], [orders]);
  const counts = useMemo(() => {
    const c = { all: list.length, "to-ship": 0, shipped: 0, delivered: 0 };
    for (const o of list) {
      const s = orderStage(o);
      if (s === "to-ship") c["to-ship"] += 1;
      else if (s === "shipped") c.shipped += 1;
      else if (s === "delivered") c.delivered += 1;
    }
    return c;
  }, [list]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((o) => {
      if (tab !== "all" && tab !== "requests" && orderStage(o) !== tab) return false;
      if (payout !== "all" && o.payout_status !== payout) return false;
      if (!q) return true;
      const haystack = [
        orderTitle(o),
        orderRef(o),
        o.id,
        orderBuyer(o),
        o.tracking_number ?? "",
        ...(Array.isArray(o.products) ? o.products.map((p) => p.name) : []),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [list, tab, payout, query]);

  const total = visible.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const first = total === 0 ? 0 : (current - 1) * PAGE_SIZE + 1;
  const last = Math.min(total, current * PAGE_SIZE);
  const rows = visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const tabs: Array<{ id: Tab; label: string; count: number | null }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "to-ship", label: "To ship", count: counts["to-ship"] },
    { id: "shipped", label: "Shipped", count: counts.shipped },
    { id: "delivered", label: "Delivered", count: counts.delivered },
    { id: "requests", label: "Refund requests", count: openRequests || null },
  ];

  const trackingPanel = (
    <StallSheet open={shipOrder !== null} onClose={() => setShipOrder(null)} title="Add tracking & mark shipped" variant="panel">
      {shipOrder ? (
        <form
          className="pc-owner-panel-body"
          onSubmit={(event) => {
            event.preventDefault();
            void runAction(shipOrder.id, "ship", { trackingNumber, carrier });
          }}
        >
          <label className="pc-owner-flabel">
            <span>Carrier</span>
            <input
              type="text"
              className="pc-owner-input"
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
              placeholder="e.g. Royal Mail"
              autoComplete="off"
            />
          </label>
          <label className="pc-owner-flabel">
            <span>Tracking code</span>
            <input
              type="text"
              className="pc-owner-input"
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              autoComplete="off"
              aria-describedby="pc-owner-track-hint"
            />
          </label>
          <p className="pc-owner-ohint" id="pc-owner-track-hint">
            {sellerShipHintCopy({
              tracked: Boolean(shipOrder.shipping_tracked),
              noHold,
              policy: earlyPayout.policy,
              completedSales: earlyPayout.completedSales,
            })}
          </p>
          {error ? (
            <p className="pc-owner-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="pc-owner-panel-actions">
            <button type="submit" className="pc-owner-btn is-primary" disabled={busyId === shipOrder.id}>
              Mark shipped
            </button>
            <button type="button" className="pc-owner-btn" onClick={() => setShipOrder(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </StallSheet>
  );

  // ---- One order ----
  if (openId) {
    const order = list.find((o) => o.id === openId);
    const back = (
      <Link href={pathname} className="pc-owner-link-accent pc-owner-back">
        Back to orders
      </Link>
    );
    if (!orders) {
      return (
        <>
          <div className="pc-owner-head is-crumb">
            <div className="pc-owner-head-text">
              <h1>Order</h1>
            </div>
          </div>
          {back}
          <StallLoadState error={loadError} onRetry={() => void load()} />
        </>
      );
    }
    if (!order) {
      return (
        <>
          <div className="pc-owner-head is-crumb">
            <div className="pc-owner-head-text">
              <h1>Order not found</h1>
            </div>
          </div>
          {back}
          <section className="pc-owner-card pc-owner-empty">
            <h2>We could not find that order</h2>
            <p>{say("It may belong to another stall, or the link is old.")}</p>
          </section>
        </>
      );
    }
    const cur = order.currency || "GBP";
    const lines = Array.isArray(order.products) ? order.products : [];
    const addr = order.address;
    const addressLine = [addr?.line1, addr?.city, addr?.postal_code].filter(Boolean).join(" \u00b7 ");
    const busy = busyId === order.id;
    return (
      <>
        <div className="pc-owner-head is-crumb">
          <div className="pc-owner-head-text">
            <h1>Order {orderRef(order)}</h1>
          </div>
        </div>
        {back}
        <div className="pc-owner-detail">
          <section className="pc-owner-card pc-owner-box is-items" aria-label="Items">
            <h2>Items</h2>
            <ul className="pc-owner-lines">
              {lines.map((line, i) => (
                <li key={`${line.product_id ?? line.name}-${i}`}>
                  <OwnerThumb src={line.image_url} className="is-large" />
                  <span className="pc-owner-line-text">
                    <strong>{line.name}</strong>
                    <span>
                      Quantity {line.quantity}
                      {line.meta ? ` \u00b7 ${line.meta}` : ""}
                    </span>
                  </span>
                  <span className="pc-owner-line-price">{formatStallMoney(Math.round(line.price * 100), cur)}</span>
                </li>
              ))}
            </ul>
            <div className="pc-owner-postage">
              <span>{order.shipping_service_name || "Postage"}</span>
              <span>{formatStallMoney(Math.round(Number(order.shipping_cost) * 100), cur)}</span>
            </div>
          </section>

          <section className="pc-owner-card pc-owner-box is-post" aria-label="Post to">
            <h2>Post to</h2>
            {addr && (addr.name || addressLine) ? (
              <address>
                {addr.name ? <span>{addr.name}</span> : null}
                {addressLine ? <span>{addressLine}</span> : null}
                {addr.country ? <span>{addr.country}</span> : null}
              </address>
            ) : (
              <p className="pc-owner-ohint">No postal address on this order (digital items).</p>
            )}
          </section>

          <section className="pc-owner-card pc-owner-box is-summary" aria-label="Order summary">
            <h2>Order summary</h2>
            <div className="pc-owner-tags">
              <StageTag order={order} />
              <PayoutTag status={order.payout_status} prefix="Payout" noHold={noHold} />
            </div>
            <div className="pc-owner-receive">
              <span>{order.payout_status === "dispute_lost" ? "Returned to buyer" : "You receive"}</span>
              <strong>
                {formatStallMoney(
                  order.payout_status === "dispute_lost" ? Math.round(Number(order.total) * 100) : order.seller_payout_minor,
                  cur,
                )}
              </strong>
            </div>
            {order.buyer_protection_fee_minor > 0 && order.payout_status !== "dispute_lost" ? (
              <p className="pc-owner-ohint">Buyer Protection {formatStallMoney(order.buyer_protection_fee_minor, cur)} is paid by the buyer.</p>
            ) : null}
            {order.tracking_number ? (
              <p className="pc-owner-ohint">
                Tracking: <strong>{order.tracking_number}</strong>
                {order.shipping_carrier ? ` (${order.shipping_carrier})` : ""}
              </p>
            ) : null}
            {problemLine(order) ? <p className="pc-owner-alert is-problem">{problemLine(order)}</p> : null}
            {!noHold && order.buyer_confirmed_at && order.fulfillment_status === "unfulfilled" && order.payout_status === "held" ? (
              <p className="pc-owner-alert">
                The buyer confirmed arrival, but you still need to mark this order as shipped to set the payout release date.
              </p>
            ) : null}
            {order.withdrawal_status ? (
              <p className="pc-owner-alert">
                EU 14-day withdrawal ({order.withdrawal_status}): {order.withdrawal_reason || "Requested by buyer"}
              </p>
            ) : null}
            {error && !shipOrder ? (
              <p className="pc-owner-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="pc-owner-oactions">
              {canShip(order) ? (
                <button type="button" className="pc-owner-btn is-primary" disabled={busy} onClick={() => startShip(order)}>
                  Add tracking
                </button>
              ) : null}
              {order.withdrawal_status === "requested" ? (
                <button type="button" className="pc-owner-btn is-primary" disabled={busy} onClick={() => void runAction(order.id, "approve_withdrawal")}>
                  Approve EU return
                </button>
              ) : null}
              {order.withdrawal_status === "approved" && !stall.coOwner ? (
                <button type="button" className="pc-owner-btn is-primary" disabled={busy} onClick={() => void runAction(order.id, "refund_withdrawal")}>
                  Confirm return &amp; refund
                </button>
              ) : null}
              {(order.payout_status === "held" || (noHold && order.payout_status === "released")) && !stall.coOwner ? (
                <button type="button" className="pc-owner-btn" disabled={busy} onClick={() => setCancelling(order)}>
                  Cancel &amp; refund 100%
                </button>
              ) : null}
              <Link href={`/dashboard/stall/messages?buyer=${encodeURIComponent(orderBuyer(order))}`} className="pc-owner-btn">
                Message buyer
              </Link>
            </div>
          </section>
        </div>
        {trackingPanel}
        <StallConfirm
          open={cancelling !== null}
          title="Cancel and refund this order?"
          body={
            cancelling?.payout_status === "released"
              ? "The buyer gets 100% back and the order is cancelled. Your payout for it comes back out of your Stripe balance first. This cannot be undone."
              : "The buyer gets 100% back and the order is cancelled. This cannot be undone."
          }
          confirmLabel="Cancel & refund"
          danger
          onClose={() => setCancelling(null)}
          onConfirm={() => {
            if (cancelling) void runAction(cancelling.id, "cancel");
          }}
        />
      </>
    );
  }

  // ---- The list ----
  const empty = orders !== null && list.length === 0;
  const filtering = query.trim() !== "" || payout !== "all" || tab !== "all";

  return (
    <>
      <div className="pc-owner-head is-plain">
        <div className="pc-owner-head-text">
          <h1>Orders</h1>
          {stall.upgraded && !stall.coOwner ? (
            <p>
              <Link href="/dashboard/stall/payouts" className="pc-owner-link-accent">
                Held money and payouts
              </Link>
            </p>
          ) : null}
        </div>
      </div>
      {error && !shipOrder ? (
        <p className="pc-owner-note" role="alert" style={{ color: "#b42318" }}>
          {error}
        </p>
      ) : null}
      {!orders ? (
        <StallLoadState error={loadError} onRetry={() => void load()} />
      ) : empty && openRequests === 0 ? (
        <section className="pc-owner-card pc-owner-empty">
          <h2>No orders yet</h2>
          <p>{say("When buyers check out on your stall, each order shows here with its postage, tracking and payout.")}</p>
        </section>
      ) : (
        <section className="pc-owner-card pc-owner-table-card is-orders" aria-label="Orders">
          <div className="pc-owner-toolbar">
            <label className="pc-owner-field">
              <Search {...ADMIN_ICON} size={16} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search orders"
                aria-label="Search orders"
                value={query}
                autoComplete="off"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <AdminDropdown
              label="Payout"
              prefix="Payout"
              align="end"
              value={payout}
              options={noHold ? NO_HOLD_PAYOUT_OPTIONS : PAYOUT_OPTIONS}
              onChange={(v) => {
                setPayout(v);
                setPage(1);
              }}
            />
          </div>
          <div className="pc-owner-utabs" role="tablist" aria-label="Orders">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={tab === t.id ? "is-active" : undefined}
                onClick={() => {
                  setTab(t.id);
                  setPage(1);
                }}
              >
                {t.label}
                {t.count !== null ? <span> {t.count}</span> : null}
              </button>
            ))}
          </div>

          {tab === "requests" ? (
            <div className="pc-owner-requests">
              {stall.id ? <IssueInbox role="seller" base={`/api/dashboard/stores/${stall.id}/issues`} /> : null}
            </div>
          ) : total === 0 ? (
            <div className="pc-owner-empty is-inline">
              <h2>{filtering ? "No orders match" : "No orders yet"}</h2>
              <p>Try a different word or clear the filters.</p>
              <button
                type="button"
                className="pc-owner-btn"
                onClick={() => {
                  setQuery("");
                  setPayout("all");
                  setTab("all");
                  setPage(1);
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <>
              <table className="pc-owner-table pc-owner-orders-table">
                <thead>
                  <tr>
                    <th className="c-order">Order</th>
                    <th className="c-buyer">Buyer</th>
                    <th className="c-date">Date</th>
                    <th className="c-ostatus">Status</th>
                    <th className="c-opayout">Payout</th>
                    <th className="c-total">Total</th>
                    <th className="c-view">
                      <span className="pc-owner-sr">View</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o) => (
                    <tr key={o.id}>
                      <td className="c-order">
                        <Link href={`${pathname}?order=${o.id}`} className="pc-owner-cell-item pc-owner-order-link" aria-label={`Open order ${orderRef(o)}`}>
                          <OrderThumb order={o} />
                          <span className="pc-owner-item-text">
                            <span className="pc-owner-item-name">{orderTitle(o)}</span>
                            <span className="pc-owner-item-cat">{orderRef(o)}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="c-buyer">{orderBuyer(o)}</td>
                      <td className="c-date">{orderDate(o.created_at)}</td>
                      <td className="c-ostatus">
                        <StageTag order={o} />
                      </td>
                      <td className="c-opayout">
                        <PayoutTag status={o.payout_status} noHold={noHold} />
                      </td>
                      <td className="c-total">{orderTotal(o)}</td>
                      <td className="c-view">
                        <Link href={`${pathname}?order=${o.id}`} className="pc-owner-link-accent">
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="pc-owner-ocards">
                {rows.map((o) => (
                  <li key={o.id}>
                    <OrderThumb order={o} />
                    <div className="pc-owner-ocard-main">
                      <strong>{orderTitle(o)}</strong>
                      <span className="pc-owner-ocard-meta">
                        {orderRef(o)} &middot; {orderDate(o.created_at)}
                      </span>
                      <span>{orderBuyer(o)}</span>
                      <StageTag order={o} />
                    </div>
                    <div className="pc-owner-ocard-side">
                      <strong>{orderTotal(o)}</strong>
                      <span>{payoutWord(o.payout_status, noHold)}</span>
                      <Link href={`${pathname}?order=${o.id}`} className="pc-owner-link-accent">
                        View order
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
              <footer className="pc-owner-foot">
                <p className="pc-owner-results">
                  Showing {first}&ndash;{last} of {total}
                </p>
                <nav className="pc-owner-pager" aria-label="Pages">
                  <button type="button" className="pc-owner-btn is-small" disabled={current <= 1} onClick={() => setPage(current - 1)}>
                    <ArrowLeft {...ADMIN_ICON} size={14} aria-hidden="true" />
                    <span className="pc-owner-long">Previous</span>
                    <span className="pc-owner-short">Prev</span>
                  </button>
                  <button type="button" className="pc-owner-btn is-small" disabled={current >= pageCount} onClick={() => setPage(current + 1)}>
                    <span>Next</span>
                    <ArrowRight {...ADMIN_ICON} size={14} aria-hidden="true" />
                  </button>
                </nav>
              </footer>
            </>
          )}
        </section>
      )}
      {trackingPanel}
    </>
  );
}

export default function StallOrdersPage() {
  return (
    <Suspense fallback={null}>
      <OrdersScreen />
    </Suspense>
  );
}
