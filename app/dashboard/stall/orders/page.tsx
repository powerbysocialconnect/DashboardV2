"use client";

import { useCallback, useEffect, useState } from "react";
import { IssueInbox } from "@/components/issues/IssueInbox";
import { issueCall } from "@/components/issues/api";
import { StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallSheet } from "@/components/stalls/StallSheet";
import { useActiveStall } from "@/components/stalls/useActiveStall";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { getStallPlanLimits } from "@/lib/stalls/plans";

interface StallOrder {
  id: string;
  created_at: string;
  status: string;
  payment_status: string;
  fulfillment_status: string | null;
  total: number;
  subtotal: number;
  shipping_cost: number;
  currency: StallCurrency;
  products: Array<{ name: string; quantity: number; price: number; digital?: boolean; meta?: string }>;
  address: { name?: string; line1?: string; city?: string; postal_code?: string; country?: string } | null;
  tracking_number: string | null;
  shipping_carrier: string | null;
  shipping_service_name: string | null;
  shipping_tracked: boolean;
  seller_payout_minor: number;
  buyer_protection_fee_minor: number;
  payout_status: string | null;
  release_at: string | null;
  problem_reason: string | null;
  withdrawal_status: string | null;
  withdrawal_reason: string | null;
}

const FILTERS = ["all", "to_ship", "shipped", "held", "frozen", "released"] as const;

export default function StallOrdersPage() {
  const stall = useActiveStall();
  const [orders, setOrders] = useState<StallOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tab, setTab] = useState<"orders" | "requests">("orders");
  const [openRequests, setOpenRequests] = useState(0);

  // "Mark shipped" bottom sheet
  const [shipOrder, setShipOrder] = useState<StallOrder | null>(null);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [carrier, setCarrier] = useState("");

  const load = useCallback(async () => {
    if (!stall.id) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-orders`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load orders.");
      setOrders(json.orders ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load orders.");
    } finally {
      setLoading(false);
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

  async function runAction(
    orderId: string,
    action: "ship" | "cancel" | "approve_withdrawal" | "refund_withdrawal",
    extra: Record<string, unknown> = {}
  ) {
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

  const visible = orders.filter((o) => {
    if (filter === "all") return true;
    if (filter === "to_ship") return o.payment_status === "paid" && o.fulfillment_status === "unfulfilled";
    if (filter === "shipped") return o.fulfillment_status === "shipped" || o.fulfillment_status === "delivered";
    return o.payout_status === filter;
  });

  return (
    <>
      <StallPageHead title="Orders" badge={`${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`} />

      <div className="pc-sd-tabs" role="tablist" aria-label="Orders and requests" style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button type="button" role="tab" aria-selected={tab === "orders"} className={`pc-sd-btn${tab === "orders" ? " is-primary" : ""}`} style={{ minHeight: 44 }} onClick={() => setTab("orders")}>
          Orders
        </button>
        <button type="button" role="tab" aria-selected={tab === "requests"} className={`pc-sd-btn${tab === "requests" ? " is-primary" : ""}`} style={{ minHeight: 44 }} onClick={() => setTab("requests")}>
          Refund requests{openRequests ? ` (${openRequests})` : ""}
        </button>
      </div>

      {tab === "requests" ? (
        stall.id ? <IssueInbox role="seller" base={`/api/dashboard/stores/${stall.id}/issues`} /> : null
      ) : (
      <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={`pc-sd-btn${filter === f ? " is-primary" : ""}`}
            style={{ minHeight: 44 }}
            onClick={() => setFilter(f)}
          >
            {f === "to_ship" ? "To ship" : f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {error ? (
        <div className="pc-sd-card" role="alert" style={{ borderColor: "#dc2626", marginBottom: 16 }}>
          <p style={{ color: "#b91c1c", margin: 0 }}>{error}</p>
        </div>
      ) : null}

      {loading ? (
        <section className="pc-sd-card">
          <p className="pc-sd-hint">Loading orders…</p>
        </section>
      ) : visible.length === 0 ? (
        <section className="pc-sd-card">
          <h2>No orders yet</h2>
          <p className="pc-sd-hint">
            When buyers check out on your stall, each order appears here as a card with shipping details,
            tracking, and payout status.
          </p>
        </section>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {visible.map((o) => {
            const cur = o.currency || "GBP";
            const items = Array.isArray(o.products) ? o.products : [];
            return (
              <article key={o.id} className="pc-sd-card" style={{ display: "grid", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div>
                    <strong>Order #{o.id.slice(0, 8)}</strong>
                    <span className="pc-sd-hint" style={{ marginLeft: 8 }}>
                      {new Date(o.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <span className="pc-sd-badge">{o.fulfillment_status || "unfulfilled"}</span>
                    {o.payout_status ? <span className="pc-sd-badge">Payout: {o.payout_status}</span> : null}
                  </div>
                </div>

                <ul className="pc-sd-list" style={{ margin: 0 }}>
                  {items.map((it, idx) => (
                    <li key={idx}>
                      {it.quantity}× {it.name}
                      {it.meta ? <strong> {it.meta}</strong> : null} ({formatStallMoney(Math.round(it.price * 100), cur)})
                    </li>
                  ))}
                </ul>

                <div className="pc-sd-hint" style={{ margin: 0 }}>
                  You receive <strong>{formatStallMoney(o.seller_payout_minor, cur)}</strong> (0% seller fee)
                  {o.buyer_protection_fee_minor > 0
                    ? ` · Buyer Protection ${formatStallMoney(o.buyer_protection_fee_minor, cur)}`
                    : ""}
                  {o.shipping_service_name ? ` · ${o.shipping_service_name}` : ""}
                </div>

                {o.address?.line1 ? (
                  <p className="pc-sd-hint" style={{ margin: 0 }}>
                    Post to: {[o.address.name, o.address.line1, o.address.city, o.address.postal_code, o.address.country].filter(Boolean).join(", ")}
                  </p>
                ) : null}

                {o.tracking_number ? (
                  <p className="pc-sd-hint" style={{ margin: 0 }}>
                    Tracking: <strong>{o.tracking_number}</strong>
                    {o.shipping_carrier ? ` (${o.shipping_carrier})` : ""}
                  </p>
                ) : null}

                {o.problem_reason ? (
                  <p style={{ color: "#b91c1c", margin: 0 }}>
                    Buyer reported a problem: {o.problem_reason}
                  </p>
                ) : null}

                {o.withdrawal_status ? (
                  <p style={{ color: "#b45309", margin: 0 }}>
                    EU 14-day withdrawal ({o.withdrawal_status}): {o.withdrawal_reason || "Requested by buyer"}
                  </p>
                ) : null}

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {o.payment_status === "paid" && o.fulfillment_status === "unfulfilled" ? (
                    <button
                      type="button"
                      className="pc-sd-btn is-primary"
                      style={{ minHeight: 44 }}
                      disabled={busyId === o.id}
                      onClick={() => {
                        setShipOrder(o);
                        setCarrier(o.shipping_service_name?.split("—")[0]?.trim() || "");
                        setTrackingNumber("");
                      }}
                    >
                      Add tracking
                    </button>
                  ) : null}

                  {o.withdrawal_status === "requested" ? (
                    <button
                      type="button"
                      className="pc-sd-btn is-primary"
                      style={{ minHeight: 44 }}
                      disabled={busyId === o.id}
                      onClick={() => void runAction(o.id, "approve_withdrawal")}
                    >
                      Approve EU return
                    </button>
                  ) : null}

                  {o.withdrawal_status === "approved" && !stall.coOwner ? (
                    <button
                      type="button"
                      className="pc-sd-btn is-primary"
                      style={{ minHeight: 44 }}
                      disabled={busyId === o.id}
                      onClick={() => void runAction(o.id, "refund_withdrawal")}
                    >
                      Confirm return &amp; refund
                    </button>
                  ) : null}

                  {o.payout_status === "held" && !stall.coOwner ? (
                    <button
                      type="button"
                      className="pc-sd-btn"
                      style={{ minHeight: 44 }}
                      disabled={busyId === o.id}
                      onClick={() => void runAction(o.id, "cancel")}
                    >
                      Cancel &amp; refund 100%
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
      </>
      )}

      <StallSheet
        open={Boolean(shipOrder)}
        onClose={() => setShipOrder(null)}
        title="Add tracking & mark shipped"
      >
        {shipOrder ? (
          <div style={{ display: "grid", gap: 12 }}>
            <p className="pc-sd-hint" style={{ margin: 0 }}>
              {shipOrder.shipping_tracked
                ? "Tracking number is required for tracked services. Payout releases when the buyer confirms, or 2 days after the expected delivery date."
                : "Untracked service. Payout releases when the buyer taps All good or 7 days after dispatch."}
            </p>
            <label className="pc-sd-field">
              <span>Carrier</span>
              <input
                type="text"
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                placeholder="e.g. Royal Mail"
                style={{ fontSize: 16, minHeight: 44 }}
              />
            </label>
            <label className="pc-sd-field">
              <span>Tracking number{shipOrder.shipping_tracked ? " (required)" : " (optional)"}</span>
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Enter tracking code"
                style={{ fontSize: 16, minHeight: 44 }}
              />
            </label>
            <button
              type="button"
              className="pc-sd-btn is-primary"
              style={{ minHeight: 44 }}
              disabled={busyId === shipOrder.id}
              onClick={() =>
                void runAction(shipOrder.id, "ship", { trackingNumber, carrier })
              }
            >
              Confirm dispatch
            </button>
          </div>
        ) : null}
      </StallSheet>
    </>
  );
}
