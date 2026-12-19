"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { StallSheet } from "@/components/stalls/StallSheet";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { BUYER_PROTECTION_LEGAL_NOTE } from "@/lib/stalls/pricing";
import "@/components/stalls/stall-dashboard.css";

interface BuyerOrderData {
  order: {
    id: string;
    createdAt: string;
    status: string;
    paymentStatus: string;
    fulfillmentStatus: string | null;
    currency: StallCurrency;
    total: number;
    subtotal: number;
    shippingCost: number;
    taxMinor: number;
    buyerProtectionFeeMinor: number;
    items: Array<{ product_id: string; name: string; quantity: number; price: number; digital?: boolean; meta?: string }>;
    trackingNumber: string | null;
    shippingCarrier: string | null;
    shippingServiceName: string | null;
    shippingTracked: boolean;
    payoutStatus: string | null;
    releaseAt: string | null;
    buyerConfirmedAt: string | null;
    problemReportedAt: string | null;
    problemReason: string | null;
    withdrawalStatus: string | null;
    canWithdrawEu: boolean;
    canConfirmAllGood: boolean;
    canReportProblem: boolean;
  };
  stall: {
    name: string;
    subdomain: string;
    trader: boolean;
  } | null;
}

export default function BuyerStallOrderPage() {
  const params = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();
  const orderId = params?.orderId || "";
  const token = searchParams.get("token") || "";

  const [data, setData] = useState<BuyerOrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const [problemOpen, setProblemOpen] = useState(false);
  const [problemReason, setProblemReason] = useState("");
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState("");

  const load = useCallback(async () => {
    if (!orderId || !token) {
      setError("This order link is missing its security token.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/stalls/orders/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load order.");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load order.");
    } finally {
      setLoading(false);
    }
  }, [orderId, token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitAction(action: "confirm" | "problem" | "withdrawal", reason?: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/stalls/orders/${encodeURIComponent(orderId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action, reason }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update order.");
      setProblemOpen(false);
      setWithdrawOpen(false);
      setNotice(
        action === "confirm"
          ? "Thanks for confirming. Payment has been released to the seller."
          : action === "problem"
          ? "We have paused the seller's payout while our team reviews your report."
          : "Your EU 14-day withdrawal request has been logged and the payout is paused."
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update order.");
    } finally {
      setBusy(false);
    }
  }

  const order = data?.order;
  const currency = order?.currency ?? "GBP";

  return (
    <main style={{ maxWidth: 680, margin: "0 auto", padding: "20px 16px 64px" }}>
      <h1 style={{ fontSize: 24, margin: "0 0 6px" }}>
        {data?.stall?.name ? `${data.stall.name} — Order` : "Your stall order"}
      </h1>
      <p className="pc-sd-hint" style={{ marginTop: 0 }}>
        {BUYER_PROTECTION_LEGAL_NOTE}
      </p>

      {error ? (
        <div className="pc-sd-card" role="alert" style={{ borderColor: "#dc2626", marginBottom: 16 }}>
          <p style={{ color: "#b91c1c", margin: 0 }}>{error}</p>
        </div>
      ) : null}

      {notice ? (
        <div className="pc-sd-card" role="status" style={{ borderColor: "#16a34a", marginBottom: 16 }}>
          <p style={{ color: "#15803d", margin: 0 }}>{notice}</p>
        </div>
      ) : null}

      {loading ? (
        <section className="pc-sd-card">
          <p className="pc-sd-hint">Loading order…</p>
        </section>
      ) : order ? (
        <div style={{ display: "grid", gap: 16 }}>
          <section className="pc-sd-card" style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <strong>Order #{order.id.slice(0, 8)}</strong>
              <span className="pc-sd-badge">Payment: {order.payoutStatus || order.paymentStatus}</span>
            </div>

            <ul className="pc-sd-list" style={{ margin: 0 }}>
              {order.items.map((it, idx) => (
                <li key={idx} style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <span>
                    {it.quantity}× {it.name} {it.meta ? `(${it.meta})` : ""}
                  </span>
                  <strong>{formatStallMoney(Math.round(it.price * 100) * it.quantity, currency)}</strong>
                </li>
              ))}
            </ul>

            <div className="pc-sd-hint" style={{ margin: 0 }}>
              Postage: {formatStallMoney(Math.round(order.shippingCost * 100), currency)} · Buyer Protection:{" "}
              {formatStallMoney(order.buyerProtectionFeeMinor, currency)}
              {order.taxMinor > 0 ? ` · Tax: ${formatStallMoney(order.taxMinor, currency)}` : ""} · Total:{" "}
              <strong>{formatStallMoney(Math.round(order.total * 100), currency)}</strong>
            </div>

            {order.trackingNumber ? (
              <p style={{ margin: 0 }}>
                Tracking: <strong>{order.trackingNumber}</strong>
                {order.shippingCarrier ? ` (${order.shippingCarrier})` : ""}
              </p>
            ) : null}

            {order.items.some((i) => i.digital) && order.paymentStatus === "paid" ? (
              <div style={{ display: "grid", gap: 8, marginTop: 4 }}>
                {order.items
                  .filter((i) => i.digital)
                  .map((it) => (
                    <a
                      key={it.product_id}
                      href={`/api/stalls/orders/${encodeURIComponent(order.id)}/download?token=${encodeURIComponent(token)}&productId=${encodeURIComponent(it.product_id)}`}
                      className="pc-sd-btn is-primary"
                      style={{ minHeight: 44, textAlign: "center", textDecoration: "none" }}
                    >
                      Download {it.name}
                    </a>
                  ))}
              </div>
            ) : null}
          </section>

          <section className="pc-sd-card" style={{ display: "grid", gap: 10 }}>
            <h2>Buyer Protection actions</h2>
            {order.payoutStatus === "released" ? (
              <p className="pc-sd-hint" style={{ margin: 0 }}>
                Order complete. Payment has been released to the seller.
              </p>
            ) : order.payoutStatus === "frozen" ? (
              <p style={{ color: "#b45309", margin: 0 }}>
                Payment is paused while we look into your request.
              </p>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                {order.canConfirmAllGood ? (
                  <button
                    type="button"
                    className="pc-sd-btn is-primary"
                    style={{ minHeight: 44 }}
                    disabled={busy}
                    onClick={() => void submitAction("confirm")}
                  >
                    All good — release payment
                  </button>
                ) : null}
                {order.canReportProblem ? (
                  <button
                    type="button"
                    className="pc-sd-btn"
                    style={{ minHeight: 44 }}
                    disabled={busy}
                    onClick={() => setProblemOpen(true)}
                  >
                    Report a problem
                  </button>
                ) : null}
                {order.canWithdrawEu ? (
                  <button
                    type="button"
                    className="pc-sd-btn"
                    style={{ minHeight: 44 }}
                    disabled={busy}
                    onClick={() => setWithdrawOpen(true)}
                  >
                    Request EU 14-day return
                  </button>
                ) : null}
              </div>
            )}
          </section>
        </div>
      ) : null}

      <StallSheet open={problemOpen} onClose={() => setProblemOpen(false)} title="Report a problem">
        <div style={{ display: "grid", gap: 12 }}>
          <p className="pc-sd-hint" style={{ margin: 0 }}>
            Reporting a problem freezes the held payment while our team reviews your claim.
          </p>
          <label className="pc-sd-field">
            <span>What happened?</span>
            <textarea
              rows={4}
              value={problemReason}
              onChange={(e) => setProblemReason(e.target.value)}
              placeholder="Item not received, damaged, or not as described…"
              style={{ fontSize: 16 }}
            />
          </label>
          <button
            type="button"
            className="pc-sd-btn is-primary"
            style={{ minHeight: 44 }}
            disabled={busy}
            onClick={() => void submitAction("problem", problemReason)}
          >
            Pause payment &amp; report
          </button>
        </div>
      </StallSheet>

      <StallSheet open={withdrawOpen} onClose={() => setWithdrawOpen(false)} title="EU 14-day withdrawal">
        <div style={{ display: "grid", gap: 12 }}>
          <p className="pc-sd-hint" style={{ margin: 0 }}>
            As an EU consumer buying from a verified business seller, you have 14 days from delivery to
            cancel and return physical items.
          </p>
          <label className="pc-sd-field">
            <span>Optional note for the seller</span>
            <textarea
              rows={3}
              value={withdrawReason}
              onChange={(e) => setWithdrawReason(e.target.value)}
              style={{ fontSize: 16 }}
            />
          </label>
          <button
            type="button"
            className="pc-sd-btn is-primary"
            style={{ minHeight: 44 }}
            disabled={busy}
            onClick={() => void submitAction("withdrawal", withdrawReason)}
          >
            Submit 14-day withdrawal
          </button>
        </div>
      </StallSheet>
    </main>
  );
}
