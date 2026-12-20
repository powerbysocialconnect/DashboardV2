"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { CheckCircle2, ShieldCheck, Truck, AlertTriangle, Link2Off, Download } from "lucide-react";
import { StallSheet } from "@/components/stalls/StallSheet";
import { SaveOrderToAccount } from "@/components/stalls/chat/SaveOrderToAccount";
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

function statusPill(order: BuyerOrderData["order"]) {
  if (order.payoutStatus === "released") return { label: "Completed · Released", tone: "is-ok" };
  if (order.payoutStatus === "frozen" || order.payoutStatus === "disputed")
    return { label: "Paused · Under review", tone: "is-neutral" };
  if (order.fulfillmentStatus === "shipped" || order.fulfillmentStatus === "delivered")
    return { label: "Shipped · Payment held", tone: "" };
  return { label: "Paid · Payment held", tone: "" };
}

/** `embedded` is the same order inside the buyer account, which has its own header. */
export default function BuyerStallOrderPage({ embedded = false }: { embedded?: boolean }) {
  const params = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();
  const orderId = params?.orderId || "";
  const token = searchParams.get("token") || "";

  const [data, setData] = useState<BuyerOrderData | null>(null);
  const [fallbackStall, setFallbackStall] = useState<{ name: string; subdomain: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [invalidLink, setInvalidLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const [problemOpen, setProblemOpen] = useState(false);
  const [problemReason, setProblemReason] = useState("");
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState("");

  const load = useCallback(async () => {
    if (!orderId) {
      setInvalidLink(true);
      setError("This order link has expired or isn't valid. Check your latest email from the stall.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setInvalidLink(false);
    try {
      const res = await fetch(
        `/api/stalls/orders/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}`
      );
      const json = await res.json();
      if (!res.ok) {
        if (json?.stall) setFallbackStall(json.stall);
        if (res.status === 403 || res.status === 404 || json?.code === "invalid_token") {
          setInvalidLink(true);
        }
        throw new Error(
          json.error ||
            `This order link has expired or isn't valid. Check your latest email from ${json?.stall?.name || "the stall"}.`
        );
      }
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
  const stallInfo = data?.stall ?? fallbackStall;
  const currency = order?.currency ?? "GBP";
  const pill = order ? statusPill(order) : null;
  // Orders keep the fee they were charged. A stall where Buyer Protection was off charged none, and
  // its order page makes no protection claim.
  const hasBp = (order?.buyerProtectionFeeMinor ?? 0) > 0;

  return (
    <div className="pc-sd-wrap is-bare" style={embedded ? undefined : { minHeight: "100dvh", background: "#f7f6f4" }}>
      {embedded ? null : (
      <header
        style={{
          background: "#ffffff",
          borderBottom: "1px solid var(--sd-border)",
          padding: "0 20px",
          height: 64,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <span className="pc-sd-brand">
            pixeo<b>stall</b>
          </span>
          {stallInfo?.name ? (
            <span className="pc-sd-badge" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {stallInfo.name}
            </span>
          ) : null}
        </div>
        {stallInfo?.subdomain ? (
          <Link
            href={`/store/${stallInfo.subdomain}`}
            className="pc-sd-btn"
            style={{ minHeight: 40, textDecoration: "none" }}
          >
            Back to stall
          </Link>
        ) : null}
      </header>
      )}

      <div style={embedded ? undefined : { maxWidth: 680, margin: "0 auto", padding: "24px 16px 64px" }}>
        {loading ? (
          <section className="pc-sd-card" style={{ textAlign: "center", padding: "36px 20px" }}>
            <p className="pc-sd-hint" style={{ margin: 0 }}>
              Loading your order…
            </p>
          </section>
        ) : invalidLink && !order ? (
          <section
            className="pc-sd-card"
            role="alert"
            style={{
              textAlign: "center",
              padding: "36px 24px",
              display: "grid",
              gap: 12,
              justifyItems: "center",
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: "50%",
                background: "#f4ecee",
                color: "#72364a",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Link2Off size={22} aria-hidden="true" />
            </div>
            <h1 style={{ fontSize: 22, margin: 0, letterSpacing: "-0.02em" }}>
              Order link unavailable
            </h1>
            <p style={{ margin: 0, color: "var(--sd-muted)", maxWidth: 440, lineHeight: 1.5 }}>
              {`This order link has expired or isn't valid. Check your latest email from ${stallInfo?.name || "the stall"}.`}
            </p>
            {stallInfo?.subdomain ? (
              <Link
                href={`/store/${stallInfo.subdomain}`}
                className="pc-sd-btn is-primary"
                style={{ minHeight: 44, marginTop: 6, textDecoration: "none" }}
              >
                Visit {stallInfo.name}
              </Link>
            ) : null}
          </section>
        ) : (
          <>
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <h1 style={{ fontSize: 26, margin: 0, letterSpacing: "-0.03em" }}>
                  {stallInfo?.name ? `${stallInfo.name} — Order` : "Your stall order"}
                </h1>
                {pill ? <span className={`pc-sd-badge ${pill.tone}`}>{pill.label}</span> : null}
              </div>
              {hasBp ? (
                <p className="pc-sd-hint" style={{ marginTop: 6 }}>
                  {BUYER_PROTECTION_LEGAL_NOTE}
                </p>
              ) : null}
            </div>

            {error ? (
              <div className="pc-sd-message is-error" role="alert">
                {error}
              </div>
            ) : null}

            {notice ? (
              <div className="pc-sd-message is-ok" role="status">
                {notice}
              </div>
            ) : null}

            {order ? (
              <div style={{ display: "grid", gap: 14 }}>
                <section className="pc-sd-card" style={{ display: "grid", gap: 12 }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    <div>
                      <strong>Order #{order.id.slice(0, 8)}</strong>
                      <span className="pc-sd-hint" style={{ marginLeft: 8 }}>
                        {new Date(order.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <span className="pc-sd-badge is-neutral">
                      {order.fulfillmentStatus === "shipped"
                        ? "Shipped"
                        : order.fulfillmentStatus === "delivered"
                        ? "Delivered"
                        : "Preparing to ship"}
                    </span>
                  </div>

                  <ul
                    style={{
                      listStyle: "none",
                      margin: 0,
                      padding: "10px 0",
                      borderTop: "1px solid var(--sd-border)",
                      borderBottom: "1px solid var(--sd-border)",
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    {order.items.map((it, idx) => (
                      <li
                        key={idx}
                        style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
                      >
                        <span>
                          {it.quantity}× {it.name}
                          {it.meta ? <span className="pc-sd-hint"> ({it.meta})</span> : null}
                        </span>
                        <strong>{formatStallMoney(Math.round(it.price * 100) * it.quantity, currency)}</strong>
                      </li>
                    ))}
                  </ul>

                  <dl style={{ margin: 0, display: "grid", gap: 6, fontSize: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", color: "var(--sd-muted)" }}>
                      <dt>Postage{order.shippingServiceName ? ` (${order.shippingServiceName})` : ""}</dt>
                      <dd style={{ margin: 0 }}>
                        {formatStallMoney(Math.round(order.shippingCost * 100), currency)}
                      </dd>
                    </div>
                    {hasBp ? (
                      <div style={{ display: "flex", justifyContent: "space-between", color: "var(--sd-muted)" }}>
                        <dt>Buyer Protection</dt>
                        <dd style={{ margin: 0 }}>
                          {formatStallMoney(order.buyerProtectionFeeMinor, currency)}
                        </dd>
                      </div>
                    ) : null}
                    {order.taxMinor > 0 ? (
                      <div style={{ display: "flex", justifyContent: "space-between", color: "var(--sd-muted)" }}>
                        <dt>Tax</dt>
                        <dd style={{ margin: 0 }}>{formatStallMoney(order.taxMinor, currency)}</dd>
                      </div>
                    ) : null}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontWeight: 700,
                        fontSize: 16,
                        paddingTop: 6,
                        borderTop: "1px solid var(--sd-border)",
                      }}
                    >
                      <dt>Total paid</dt>
                      <dd style={{ margin: 0 }}>
                        {formatStallMoney(Math.round(order.total * 100), currency)}
                      </dd>
                    </div>
                  </dl>

                  {order.trackingNumber ? (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: 10,
                        background: "#f7f6f4",
                        border: "1px solid var(--sd-border)",
                      }}
                    >
                      <Truck size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                      <div style={{ fontSize: 14 }}>
                        <strong>{order.shippingCarrier || "Tracked delivery"}</strong> · Tracking{" "}
                        <code>{order.trackingNumber}</code>
                      </div>
                    </div>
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
                            style={{ minHeight: 44, textDecoration: "none", justifyContent: "center" }}
                          >
                            <Download size={16} aria-hidden="true" /> Download {it.name}
                          </a>
                        ))}
                    </div>
                  ) : null}
                </section>

                <section className="pc-sd-card" style={{ display: "grid", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <ShieldCheck size={20} aria-hidden="true" />
                    <h2 style={{ margin: 0 }}>{hasBp ? "Buyer Protection" : "Your order"}</h2>
                  </div>

                  {order.payoutStatus === "released" ? (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "#eef7f0",
                        border: "1px solid #b9dcc3",
                        color: "#1d5a31",
                      }}
                    >
                      <CheckCircle2 size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                      <span>Order complete. Payment has been released to the seller.</span>
                    </div>
                  ) : order.payoutStatus === "frozen" || order.payoutStatus === "disputed" ? (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "#fef7ec",
                        border: "1px solid #f0d3a2",
                        color: "#8a5200",
                      }}
                    >
                      <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                      <span>
                        Payment is paused while our team looks into your report
                        {order.problemReason ? `: "${order.problemReason}"` : "."}
                      </span>
                    </div>
                  ) : (
                    <>
                      <p className="pc-sd-hint" style={{ margin: 0 }}>
                        {hasBp
                          ? "Your payment is held safely until your order arrives. Tap “All good” once you are happy with it, or report a problem to pause the payout."
                          : "Tap “All good” once your order arrives and you are happy with it, or report a problem."}
                      </p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                        {order.canConfirmAllGood ? (
                          <button
                            type="button"
                            className="pc-sd-btn is-primary"
                            style={{ minHeight: 44 }}
                            disabled={busy}
                            onClick={() => void submitAction("confirm")}
                          >
                            <CheckCircle2 size={16} aria-hidden="true" /> All good — release payment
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
                            <AlertTriangle size={16} aria-hidden="true" /> Report a problem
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
                    </>
                  )}
                </section>

                {token ? (
                  <SaveOrderToAccount orderId={order.id} token={token} subdomain={stallInfo?.subdomain} />
                ) : null}
              </div>
            ) : null}
          </>
        )}

        <StallSheet open={problemOpen} onClose={() => setProblemOpen(false)} title="Report a problem">
          <div style={{ display: "grid", gap: 12 }}>
            <p className="pc-sd-hint" style={{ margin: 0 }}>
              {hasBp
                ? "Reporting a problem freezes the held payment while our team reviews your claim."
                : "Reporting a problem pauses the seller payout while our team reviews your report."}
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
      </div>
    </div>
  );
}
