"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { BuyIcon, ItemPhoto } from "@/components/stalls/buyer/BuyIcon";
import { BuyerPlainFrame } from "@/components/stalls/buyer/BuyerFrame";
import { orderStatus, shortOrderId } from "@/components/stalls/buyer/orderStatus";
import { StallSheet } from "@/components/stalls/StallSheet";
import { BuyerIssues } from "@/components/issues/BuyerIssues";
import { SaveOrderToAccount } from "@/components/stalls/chat/SaveOrderToAccount";
import { buildTrackingUrl } from "@/lib/commerce/carriers";
import { clearStallBagOnce, isOrderPaidForBagClear } from "@/lib/stalls/clearBagAfterOrder";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { BUYER_PROTECTION_LEGAL_NOTE, BUYER_PROTECTION_NO_HOLD_NOTE } from "@/lib/stalls/pricing";
import { buildStorefrontUrl, isPlatformControlPlaneHost } from "@/lib/stores/routing";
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
    discountMinor?: number;
    shippingCost: number;
    taxMinor: number;
    buyerProtectionFeeMinor: number;
    items: Array<{ product_id: string; name: string; quantity: number; price: number; digital?: boolean; meta?: string; variant_label?: string; image_url?: string | null }>;
    fulfilledAt?: string | null;
    deliveredAt?: string | null;
    trackingNumber: string | null;
    shippingCarrier: string | null;
    shippingServiceName: string | null;
    shippingTracked: boolean;
    payoutStatus: string | null;
    payoutReleasedAt?: string | null;
    releaseAt: string | null;
    buyerConfirmedAt: string | null;
    problemReportedAt: string | null;
    problemReason: string | null;
    withdrawalStatus: string | null;
    /** The seller was paid straight away: nothing here may speak of a held or released payment. */
    noHold?: boolean;
    canWithdrawEu: boolean;
    canConfirmAllGood: boolean;
    canReportProblem: boolean;
  };
  stall: {
    name: string;
    subdomain: string;
    trader: boolean;
    upgraded?: boolean;
  } | null;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Paid, posted, delivered, completed. Dates come from the order; a step without one is still to come. */
function progress(order: BuyerOrderData["order"]) {
  const posted = order.fulfillmentStatus === "shipped" || order.fulfillmentStatus === "delivered";
  const confirmed = order.noHold ? order.buyerConfirmedAt : null;
  const delivered = order.fulfillmentStatus === "delivered" || Boolean(confirmed);
  const released = order.noHold ? Boolean(confirmed) : order.payoutStatus === "released";
  const refunded = order.paymentStatus === "refunded";
  const bankReturned = order.payoutStatus === "dispute_lost";
  const paused = order.payoutStatus === "frozen" || order.payoutStatus === "disputed";
  const completedAt = order.buyerConfirmedAt || order.payoutReleasedAt || null;
  return [
    { label: "Paid", done: true, note: day(order.createdAt) },
    { label: "Posted", done: posted, note: posted ? (order.fulfilledAt ? day(order.fulfilledAt) : "Done") : refunded || bankReturned ? "Not posted" : "Being prepared" },
    { label: "Delivered", done: delivered, note: delivered ? (order.deliveredAt || confirmed ? day((order.deliveredAt || confirmed)!) : "Done") : posted ? "On its way" : "Not yet" },
    {
      label: refunded ? "Refunded" : bankReturned ? "Returned" : "Completed",
      done: released || refunded || bankReturned,
      note: refunded || bankReturned
        ? "Money returned"
        : released
          ? completedAt
            ? day(completedAt)
            : "Done"
          : paused
            ? "Paused"
            : delivered
              ? "Awaiting you"
              : "Not yet",
    },
  // A returned payment on a parcel that never arrived has no delivery still to come.
  ].filter((step) => !(bankReturned && !delivered && step.label === "Delivered"));
}

/**
 * `embedded` is the same order inside the buyer account, which has its own header, knows the address
 * and can link to the buyer's chat with the seller.
 */
export default function BuyerStallOrderPage({
  embedded = false,
  address = [],
  messageHref,
}: {
  embedded?: boolean;
  address?: string[];
  messageHref?: string;
}) {
  const params = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();
  const orderId = params?.orderId || "";
  const token = searchParams.get("token") || "";
  const paidParam = searchParams.get("paid");

  const [data, setData] = useState<BuyerOrderData | null>(null);
  const [fallbackStall, setFallbackStall] = useState<{ name: string; subdomain: string; upgraded?: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [invalidLink, setInvalidLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [currentHost, setCurrentHost] = useState<string | null>(null);
  useEffect(() => {
    setCurrentHost(window.location.host);
  }, []);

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

  async function submitAction(action: "confirm" | "withdrawal", reason?: string) {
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
      setWithdrawOpen(false);
      setNotice(
        action === "confirm"
          ? !noHold && json.payoutStatus === "released"
            ? "Thanks for confirming. Payment has been released to the seller."
            : "Thanks for confirming."
          : noHold
            ? "Your EU 14-day withdrawal request has been logged."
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
  const noHold = Boolean(order?.noHold);
  const stallInfo = data?.stall ?? fallbackStall;
  const currency = order?.currency ?? "GBP";
  // Orders keep the fee they were charged. A stall where Buyer Protection was off charged none, and
  // its order page makes no protection claim.
  const hasBp = (order?.buyerProtectionFeeMinor ?? 0) > 0;
  // Avoid SSR/browser mismatch: only switch to "/" once we know the browser is on a stall host.
  const onStallHost = currentHost !== null && !isPlatformControlPlaneHost(currentHost);
  const stallHref = stallInfo?.subdomain
    ? onStallHost
      ? "/"
      : buildStorefrontUrl({ subdomain: stallInfo.subdomain, currentHost }) ?? `/store/${stallInfo.subdomain}`
    : null;
  const contactHref = messageHref ?? stallHref;

  // Clear this stall's saved bag once per paid order return (never on refresh after starting a new bag).
  useEffect(() => {
    if (!order || !stallInfo?.subdomain || paidParam !== "1") return;
    if (!isOrderPaidForBagClear(order)) return;
    clearStallBagOnce({
      storage: typeof window !== "undefined" ? window.localStorage : null,
      orderId,
      subdomain: stallInfo.subdomain,
      paidParam,
      order,
    });
  }, [order, stallInfo?.subdomain, orderId, paidParam]);

  // If the webhook is a few seconds late on a paid=1 return, poll briefly until the order becomes paid.
  const orderStatusValue = order?.status ?? null;
  const orderPaymentStatusValue = order?.paymentStatus ?? null;
  const pollTriesRef = useRef(0);
  useEffect(() => {
    pollTriesRef.current = 0;
  }, [orderId, token, paidParam]);
  useEffect(() => {
    if (paidParam !== "1" || !orderStatusValue) return;
    if (
      isOrderPaidForBagClear({
        status: orderStatusValue,
        paymentStatus: orderPaymentStatusValue,
      })
    ) {
      return;
    }
    if (orderStatusValue !== "pending") return;
    const maxTries = 15;
    if (pollTriesRef.current >= maxTries) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      pollTriesRef.current += 1;
      const reachedCap = pollTriesRef.current >= maxTries;
      try {
        const res = await fetch(
          `/api/stalls/orders/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}`
        );
        if (!res.ok) {
          if (reachedCap) window.clearInterval(timer);
          return;
        }
        const json = (await res.json()) as BuyerOrderData;
        if (cancelled) return;
        if (json?.order) {
          setData(json);
          if (isOrderPaidForBagClear(json.order) || json.order.status !== "pending" || reachedCap) {
            window.clearInterval(timer);
          }
        }
      } catch {
        // Retry on next tick up to maxTries.
      }
      if (reachedCap) window.clearInterval(timer);
    }, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [paidParam, orderStatusValue, orderPaymentStatusValue, orderId, token]);

  // "Confirm it arrived" in the orders list lands on that question, which only shows once the order loads.
  const loaded = Boolean(order);
  useEffect(() => {
    if (loaded && window.location.hash === "#arrived") {
      document.getElementById("arrived")?.scrollIntoView({ block: "center" });
    }
  }, [loaded]);

  const messages = (
    <>
      {error ? (
        <p className="pc-buy-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="pc-buy-ok" role="status">
          {notice}
        </p>
      ) : null}
    </>
  );

  function thankYou(placed: BuyerOrderData["order"]) {
    const href = `/stall-order/${placed.id}?token=${encodeURIComponent(token)}`;
    const first = placed.items[0];
    return (
      <div className="pc-buy-thanks">
        <span className="pc-buy-empty-icon">
          <BuyIcon name="check" size={20} />
        </span>
        <h1>Order placed</h1>
        <p className="pc-buy-lede">We emailed your receipt and order link.</p>
        <section className="pc-buy-card pc-buy-thanks-item">
          <ItemPhoto src={first?.image_url} digital={first?.digital} size={64} />
          <div>
            <strong>{placed.items.map((i) => i.name).join(", ")}</strong>
            <span>
              {stallInfo?.name ? `${stallInfo.name} · ` : ""}Order {shortOrderId(placed.id)}
            </span>
          </div>
          <Link href={href} className="pc-buy-link">
            View order
          </Link>
          <b>{formatStallMoney(Math.round(placed.total * 100), currency)}</b>
        </section>
        <SaveOrderToAccount orderId={placed.id} token={token} subdomain={stallInfo?.subdomain} skipHref={href} upgraded={stallInfo?.upgraded} />
      </div>
    );
  }

  function details(order: BuyerOrderData["order"]) {
    const status = orderStatus(order);
    const digitalItems = order.items.filter((i) => i.digital);
    const digital = order.items.length > 0 && digitalItems.length === order.items.length;
    const released = order.noHold ? Boolean(order.buyerConfirmedAt) : order.payoutStatus === "released";
    const returning = Boolean(order.noHold) && status.label === "Return requested";
    const paused = order.payoutStatus === "frozen" || order.payoutStatus === "disputed";
    const refunded = order.paymentStatus === "refunded";
    const bankReturned = order.payoutStatus === "dispute_lost";
    const posted = order.fulfillmentStatus === "shipped" || order.fulfillmentStatus === "delivered";
    const canAct = (order.noHold || !released) && !paused && !bankReturned && (order.canConfirmAllGood || order.canWithdrawEu);
    const trackingUrl = buildTrackingUrl(order.shippingCarrier, order.trackingNumber);
    const itemsMinor = order.items.reduce((sum, it) => sum + Math.round(it.price * 100) * it.quantity, 0);
    const showConfirm = canAct && order.canConfirmAllGood;
    const showReturn = canAct && order.canWithdrawEu;
    const message = contactHref ? (
      <Link href={contactHref} className="pc-buy-btn pc-buy-message">
        Message seller
      </Link>
    ) : null;

    return (
      <>
        <h1>Order {shortOrderId(order.id)}</h1>
        {messages}
        <div className="pc-buy-band pc-buy-od-band">
          <strong className={`pc-buy-status ${status.tone}`}>
            {digital && status.label === "Paid" ? "Ready to download" : status.label}
          </strong>
          <span>{day(order.createdAt)}</span>
        </div>
        <div className="pc-buy-od">
          <div className="pc-buy-od-top">
            {!digital ? (
              <ol className="pc-buy-steps" aria-label="Delivery progress">
                {progress(order).map((step) => (
                  <li key={step.label} className={step.done ? "is-done" : undefined}>
                    <span className="pc-buy-step" aria-hidden="true" />
                    <span className="pc-buy-sr">{step.done ? "Done:" : "To come:"}</span>
                    <strong>{step.label}</strong>
                    <span>{step.note}</span>
                  </li>
                ))}
              </ol>
            ) : null}

            {digitalItems.length > 0 && order.paymentStatus === "paid" ? (
              <section className="pc-buy-sec">
                <h2>Downloads</h2>
                <p className="pc-buy-text">
                  {digitalItems.length === 1 ? "Your file is ready to download." : "Your files are ready to download."}
                </p>
                <div className="pc-buy-od-actions">
                  {digitalItems.map((it, i) => (
                    <a
                      key={`${it.product_id}-${i}`}
                      href={`/api/stalls/orders/${encodeURIComponent(order.id)}/download?token=${encodeURIComponent(token)}&productId=${encodeURIComponent(it.product_id)}`}
                      className="pc-buy-btn is-primary"
                    >
                      {digitalItems.length === 1 ? "Download file" : `Download ${it.name}`}
                    </a>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="pc-buy-sec" id="arrived">
              <h2>
                {bankReturned
                  ? "Payment returned by your bank"
                  : returning
                  ? "Return requested"
                  : paused
                  ? order.noHold
                    ? "Problem open"
                    : "Payment paused"
                  : released
                    ? "Order complete"
                    : refunded
                      ? "Order refunded"
                      : order.buyerConfirmedAt
                        ? "Order confirmed"
                        : digital
                        ? "Need help?"
                        : posted
                          ? "Has it arrived?"
                          : "Your order"}
              </h2>
              <p className="pc-buy-text">
                {bankReturned
                  ? "Your bank decided the dispute in your favour, so this order is closed."
                  : returning
                  ? "Message the seller to arrange your return."
                  : paused
                  ? order.noHold
                    ? "This order is being looked into."
                    : "Payment is paused while your request is open."
                  : released
                    ? order.noHold
                      ? "You confirmed that your order arrived."
                      : "Payment has been released to the seller."
                    : refunded
                      ? "Your money has been returned to the way you paid."
                      : order.buyerConfirmedAt
                        ? digital
                          ? "You confirmed that your download works."
                          : "You confirmed that your order arrived."
                      : digital
                        ? order.canConfirmAllGood
                          ? "Message the seller about your file, or confirm once you’ve checked it works."
                          : "Message the seller if you can’t open your file."
                        : order.canConfirmAllGood
                          ? "Confirm once it is with you and everything looks right."
                          : posted
                            ? "Message the seller if something is not right."
                            : "The seller is getting your order ready."}
              </p>
              {showConfirm || message || showReturn ? (
                <div className="pc-buy-od-actions">
                  {showConfirm ? (
                    <button type="button" className="pc-buy-btn is-primary" disabled={busy} onClick={() => void submitAction("confirm")}>
                      {digital ? "Confirm it works" : "Confirm it arrived"}
                    </button>
                  ) : null}
                  {message}
                  {showReturn ? (
                    <button type="button" className="pc-buy-btn" disabled={busy} onClick={() => setWithdrawOpen(true)}>
                      Request EU 14-day return
                    </button>
                  ) : null}
                </div>
              ) : null}
              {!digital && (trackingUrl || order.trackingNumber) ? (
                <div className="pc-buy-od-track">
                  {trackingUrl ? (
                    <a className="pc-buy-link" href={trackingUrl} target="_blank" rel="noreferrer">
                      Track with {order.shippingCarrier}
                    </a>
                  ) : null}
                  {order.trackingNumber ? (
                    <p>
                      {trackingUrl ? "" : `${order.shippingCarrier || "Tracked delivery"} · `}Tracking number {order.trackingNumber}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>
          </div>

          <section className="pc-buy-sec pc-buy-od-items">
            <h2>Items</h2>
            <ul>
              {order.items.map((it, i) => (
                <li key={`${it.product_id}-${i}`}>
                  <ItemPhoto src={it.image_url} digital={it.digital} />
                  <div>
                    <h3>{it.name}</h3>
                    <p>{[it.variant_label || it.meta || (it.digital ? "Digital item" : ""), `Qty ${it.quantity}`].filter(Boolean).join(" · ")}</p>
                    {stallInfo?.name ? <p className="pc-buy-od-seller">{stallInfo.name} · {stallInfo.upgraded ? "store" : "stall"}</p> : null}
                  </div>
                  <strong>{formatStallMoney(Math.round(it.price * 100) * it.quantity, currency)}</strong>
                </li>
              ))}
            </ul>
          </section>

          <div className="pc-buy-od-side">
            <section className="pc-buy-sec">
              <h2>Order total</h2>
              <dl className="pc-buy-price">
                <div>
                  <dt>Items</dt>
                  <dd>{formatStallMoney(itemsMinor, currency)}</dd>
                </div>
                {hasBp ? (
                  <div>
                    <dt>Buyer Protection</dt>
                    <dd>{formatStallMoney(order.buyerProtectionFeeMinor, currency)}</dd>
                  </div>
                ) : null}
                {!digital || order.shippingCost > 0 ? (
                  <div>
                    <dt>Postage{order.shippingServiceName ? ` · ${order.shippingServiceName}` : ""}</dt>
                    <dd>{formatStallMoney(Math.round(order.shippingCost * 100), currency)}</dd>
                  </div>
                ) : null}
                {(order.discountMinor ?? 0) > 0 ? (
                  <div>
                    <dt>Discount</dt>
                    <dd>-{formatStallMoney(order.discountMinor!, currency)}</dd>
                  </div>
                ) : null}
                <div className="is-total">
                  <dt>Total</dt>
                  <dd>{formatStallMoney(Math.round(order.total * 100), currency)}</dd>
                </div>
                {order.taxMinor > 0 ? (
                  <div className="is-included">
                    <dt>Includes tax</dt>
                    <dd>{formatStallMoney(order.taxMinor, currency)}</dd>
                  </div>
                ) : null}
              </dl>
              {hasBp ? <p className="pc-buy-hint">{order.noHold ? BUYER_PROTECTION_NO_HOLD_NOTE : BUYER_PROTECTION_LEGAL_NOTE}</p> : null}
            </section>
            {address.length > 0 && !digital ? (
              <section className="pc-buy-sec">
                <h2>Delivery address</h2>
                <address>
                  {address.map((line, i) => (
                    <span key={i}>{line}</span>
                  ))}
                </address>
              </section>
            ) : null}
            {token ? <SaveOrderToAccount orderId={order.id} token={token} subdomain={stallInfo?.subdomain} upgraded={stallInfo?.upgraded} /> : null}
          </div>

          {order.paymentStatus === "paid" || order.paymentStatus === "refunded" ? (
            <div id="issues" className="pc-buy-od-issues">
              <BuyerIssues orderId={order.id} noHold={order.noHold} token={token || undefined} kind={data?.stall?.trader ? "business" : "private"} onChanged={() => void load()} />
            </div>
          ) : null}
        </div>
      </>
    );
  }

  const content = (
    <>
      {loading && !order ? (
        <>
          <h1>Order {shortOrderId(orderId)}</h1>
          <p className="pc-buy-od-state" role="status">
            Loading your order...
          </p>
        </>
      ) : invalidLink && !order ? (
        <section className="pc-buy-od-state" role="alert">
          <h1>Order link unavailable</h1>
          <p>{`This order link has expired or isn’t valid. Check your latest email from ${stallInfo?.name || "the stall"}.`}</p>
          {stallHref ? (
            <Link href={stallHref} className="pc-buy-btn">
              Visit {stallInfo?.name}
            </Link>
          ) : null}
        </section>
      ) : !order ? (
        <>
          <h1>Order {shortOrderId(orderId)}</h1>
          <section className="pc-buy-od-state">
            <p>Could not load this order</p>
            {messages}
            <button type="button" className="pc-buy-btn" onClick={() => void load()}>
              Try again
            </button>
          </section>
        </>
      ) : !embedded && token && searchParams.get("paid") === "1" ? (
        thankYou(order)
      ) : (
        details(order)
      )}

      <StallSheet open={withdrawOpen} onClose={() => setWithdrawOpen(false)} title="EU 14-day withdrawal">
        <div className="pc-buy-stack">
          <p className="pc-buy-text">
            As an EU consumer buying from a verified business seller, you have 14 days from delivery to cancel and
            return physical items.
          </p>
          <label className="pc-buy-field">
            <span>Note for the seller (optional)</span>
            <textarea rows={3} value={withdrawReason} onChange={(e) => setWithdrawReason(e.target.value)} />
          </label>
          {withdrawOpen && error ? (
            <p className="pc-buy-error" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            className="pc-buy-btn is-primary is-wide"
            disabled={busy}
            onClick={() => void submitAction("withdrawal", withdrawReason)}
          >
            Submit 14-day withdrawal
          </button>
          <button type="button" className="pc-buy-btn is-wide" onClick={() => setWithdrawOpen(false)}>
            Cancel
          </button>
        </div>
      </StallSheet>
    </>
  );

  return embedded ? content : <BuyerPlainFrame>{content}</BuyerPlainFrame>;
}
