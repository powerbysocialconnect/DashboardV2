"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ADMIN_ICON } from "@/components/stalls/StallAdminMenu";
import { StallLoadState } from "@/components/stalls/StallDashboardShell";
import { OrderThumb, PayoutTag, orderDate, orderRef, orderTitle, type StallOrder } from "@/components/stalls/StallOrderUi";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { BUYER_PROTECTION_LEGAL_NOTE, BUYER_PROTECTION_NO_HOLD_NOTE, buyerProtectionFormulaLabel } from "@/lib/stalls/pricing";
import { sellerEarlyPayoutRuleCopy, type StallEarlyPayoutPolicy } from "@/lib/stalls/shipping";

interface PayoutOrderRow {
  id: string;
  created_at: string;
  currency: StallCurrency;
  seller_payout_minor: number;
  buyer_protection_fee_minor: number;
  payout_status: string;
  release_at: string | null;
  stripe_transfer_id: string | null;
  shipping_service_name: string | null;
}

interface ConnectData {
  accountId: string | null;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  countryCode: string;
  currency: StallCurrency;
  sellerType: "private" | "trader";
  traderKind?: "individual" | "company" | null;
  trader: {
    businessName: string;
    businessAddress: string;
    registrationNumber: string;
    verifiedAt: string | null;
  };
  balances: {
    heldMinor: number;
    releasedMinor: number;
    frozenMinor: number;
    refundedMinor: number;
  };
  payouts: PayoutOrderRow[];
  /** This stall is paid as soon as the buyer pays. */
  noHold?: boolean;
  earlyPayout?: {
    policy: StallEarlyPayoutPolicy;
    completedSales: number;
    minCompletedSales: number;
    eligible: boolean;
  };
}

const PAGE_SIZE = 10;

function countryName(code: string) {
  try {
    return new Intl.DisplayNames(["en-GB"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

export default function StallPayoutsPage() {
  const stall = useActiveStall();
  const [data, setData] = useState<ConnectData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [bizName, setBizName] = useState("");
  const [bizAddr, setBizAddr] = useState("");
  const [bizReg, setBizReg] = useState("");

  const [page, setPage] = useState(1);
  // Payout rows carry no item name or photo, so they are matched to the stall's orders.
  const { data: orderData } = useStallData<{ orders: StallOrder[] }>(stall.id, "stall-orders", { cache: true });

  const seqRef = useRef(0);

  const load = useCallback(async () => {
    if (!stall.id) return;
    const seq = ++seqRef.current;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-connect`, {
        cache: "no-store",
      });
      const json = (await res.json()) as ConnectData & { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not load payout details.");
      if (seq !== seqRef.current) return;
      setData(json);
      setBizName(json.trader?.businessName || "");
      setBizAddr(json.trader?.businessAddress || "");
      setBizReg(json.trader?.registrationNumber || "");
      setLoading(false);

      // Refresh live status from Stripe in the background without blocking the screen.
      if (json.accountId) {
        fetch(`/api/dashboard/stores/${stall.id}/stall-connect?refresh=1`, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((fresh: ConnectData | null) => {
            if (!fresh || seq !== seqRef.current) return;
            setData(fresh);
          })
          .catch(() => {});
      }
    } catch (e) {
      if (seq !== seqRef.current) return;
      setError(e instanceof Error ? e.message : "Could not load payout details.");
      setLoading(false);
    }
  }, [stall.id]);

  useEffect(() => {
    void load();
    return () => {
      seqRef.current += 1;
    };
  }, [load]);

  async function startConnect(action: "onboard" | "dashboard") {
    if (!stall.id) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-connect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not open Stripe Connect.");
      if (json.url) window.location.href = json.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open Stripe Connect.");
    } finally {
      setBusy(false);
    }
  }

  async function saveTraderDetails() {
    if (!stall.id) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-connect`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: bizName,
          businessAddress: bizAddr,
          registrationNumber: bizReg,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save business details.");
      setNotice("Business details saved for verification.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save business details.");
    } finally {
      setBusy(false);
    }
  }

  const currency = data?.currency ?? "GBP";
  const noHold = data?.noHold === true;
  const payouts = data?.payouts ?? [];
  const pageCount = Math.max(1, Math.ceil(payouts.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const first = payouts.length === 0 ? 0 : (current - 1) * PAGE_SIZE + 1;
  const last = Math.min(payouts.length, current * PAGE_SIZE);
  const orders = new Map((orderData?.orders ?? []).map((o) => [o.id, o]));
  const rows = payouts.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((p) => {
    const order = orders.get(p.id);
    return {
      id: p.id,
      href: `/dashboard/stall/orders?order=${p.id}`,
      order: order ?? { products: [] },
      title: order ? orderTitle(order) : "Order",
      ref: orderRef(p),
      date: orderDate(p.created_at),
      releases: p.release_at && p.payout_status === "held" && !noHold ? `Releases ${orderDate(p.release_at)}` : "",
      status: p.payout_status,
      amount: formatStallMoney(p.seller_payout_minor, p.currency || currency),
    };
  });

  const summary = [
    { label: noHold ? "Sending" : "Held", minor: data?.balances.heldMinor ?? 0, hint: noHold ? "On its way to Stripe" : "Awaiting release" },
    { label: "Released", minor: data?.balances.releasedMinor ?? 0, hint: "Sent to Stripe" },
    { label: "Frozen", minor: data?.balances.frozenMinor ?? 0, hint: "Disputed" },
  ];
  const amountChars = Math.max(...summary.map((card) => formatStallMoney(card.minor, currency).length));

  return (
    <>
      <div className="pc-owner-head is-plain">
        <div className="pc-owner-head-text">
          <h1>{stall.upgraded ? "Payouts from before your upgrade" : "Payouts"}</h1>
        </div>
      </div>
      {stall.upgraded ? (
        <p style={{ margin: "-6px 0 16px" }}>
          <Link href="/dashboard/stall/orders" className="pc-owner-link-accent">
            Orders from before your upgrade
          </Link>
        </p>
      ) : null}

      {error && data ? (
        <p className="pc-owner-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="pc-owner-note" role="status">
          {notice}
        </p>
      ) : null}

      {!data ? (
        <StallLoadState error={loading ? null : error || null} onRetry={() => void load()} />
      ) : (
        <div className="pc-owner-pay">
          <section className="pc-owner-card pc-owner-pay-card pc-owner-connect">
            <div className="pc-owner-connect-text">
              <h2>{stall.upgraded ? "Stripe" : "Stripe Connect Express"}</h2>
              {data.payoutsEnabled ? (
                <>
                  <span className="pc-owner-tag is-delivered">
                    <i aria-hidden="true" />
                    Connected
                  </span>
                  <p>
                    {countryName(data.countryCode)} &middot; {currency}
                  </p>
                </>
              ) : (
                <>
                  <span className="pc-owner-tag is-to-ship">
                    <i aria-hidden="true" />
                    Setup incomplete
                  </span>
                  <p>
                    {stall.upgraded ? (
                      "Finish Stripe setup in your store settings to receive this money. It uses the same Stripe account."
                    ) : (
                      <>
                        Connect your bank through Stripe Express so buyers can check out on your stall
                        {stall.buyerProtection !== false ? " and receive Buyer Protection" : ""}.
                      </>
                    )}
                  </p>
                </>
              )}
            </div>
            {stall.upgraded && !data.payoutsEnabled ? (
              <Link href="/dashboard/settings#payments" className="pc-owner-btn is-primary">
                Finish Stripe setup
              </Link>
            ) : (
              <button
                type="button"
                className="pc-owner-btn is-primary"
                disabled={busy}
                onClick={() => void startConnect(data.payoutsEnabled ? "dashboard" : "onboard")}
              >
                {data.payoutsEnabled
                  ? "Open Stripe Express dashboard"
                  : data.accountId
                    ? "Continue bank setup"
                    : "Connect your bank"}
              </button>
            )}
          </section>

          <section aria-labelledby="pc-owner-sum-title">
            <h2 className="pc-owner-sum-title" id="pc-owner-sum-title">
              Payout summary
            </h2>
            <div className="pc-owner-sum" style={{ "--chars": amountChars } as CSSProperties}>
              {summary.map((card) => (
                <div key={card.label} className="pc-owner-card">
                  <span>{card.label}</span>
                  <strong>{formatStallMoney(card.minor, currency)}</strong>
                  <span>{card.hint}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="pc-owner-card pc-owner-table-card is-orders is-payouts" aria-labelledby="pc-owner-recent-title">
            <h2 className="pc-owner-pay-title" id="pc-owner-recent-title">
              Recent payouts
            </h2>
            {payouts.length === 0 ? (
              <div className="pc-owner-empty is-inline">
                <p>{stall.upgraded ? "No orders from before your upgrade are waiting for a payout." : "No stall payouts yet. Paid orders will appear here."}</p>
              </div>
            ) : (
              <>
                <table className="pc-owner-table pc-owner-orders-table">
                  <thead>
                    <tr>
                      <th className="c-order">Order</th>
                      <th className="c-date">Date</th>
                      <th className="c-ostatus">Status</th>
                      <th className="c-total">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="c-order">
                          <Link href={r.href} className="pc-owner-cell-item pc-owner-order-link" aria-label={`Open order ${r.ref}`}>
                            <OrderThumb order={r.order} />
                            <span className="pc-owner-item-text">
                              <span className="pc-owner-item-name">{r.title}</span>
                              <span className="pc-owner-item-cat">{r.ref}</span>
                            </span>
                          </Link>
                        </td>
                        <td className="c-date">{r.date}</td>
                        <td className="c-ostatus">
                          <PayoutTag status={r.status} noHold={noHold} />
                          {r.releases ? <span className="pc-owner-releases">{r.releases}</span> : null}
                        </td>
                        <td className="c-total">{r.amount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <ul className="pc-owner-ocards">
                  {rows.map((r) => (
                    <li key={r.id}>
                      <OrderThumb order={r.order} />
                      <Link href={r.href} className="pc-owner-ocard-main pc-owner-order-link">
                        <strong>{r.title}</strong>
                        <span className="pc-owner-ocard-meta">
                          {r.ref} &middot; {r.date}
                        </span>
                        {r.releases ? <span className="pc-owner-ocard-meta">{r.releases}</span> : null}
                      </Link>
                      <div className="pc-owner-ocard-side">
                        <strong>{r.amount}</strong>
                        <PayoutTag status={r.status} noHold={noHold} />
                      </div>
                    </li>
                  ))}
                </ul>
                <footer className="pc-owner-foot">
                  <p className="pc-owner-results">
                    Showing {first}&ndash;{last} of {payouts.length}
                  </p>
                  <nav className="pc-owner-pager" aria-label="Pages">
                    <button type="button" className="pc-owner-btn is-small" disabled={current <= 1} onClick={() => setPage(current - 1)}>
                      <ArrowLeft {...ADMIN_ICON} size={14} aria-hidden="true" />
                      <span className="pc-owner-long">Previous</span>
                      <span className="pc-owner-short">Prev</span>
                    </button>
                    <button type="button" className="pc-owner-btn is-small" disabled={current >= pageCount} onClick={() => setPage(current + 1)}>
                      Next
                      <ArrowRight {...ADMIN_ICON} size={14} aria-hidden="true" />
                    </button>
                  </nav>
                </footer>
              </>
            )}
          </section>

          <section className="pc-owner-card pc-owner-pay-card pc-owner-how">
            <h2>{noHold ? "How payouts work" : "How held payouts work"}</h2>
            <ul>
              <li>You receive 100% of the item price and postage. Seller fee is 0%.</li>
              {stall.buyerProtection !== false ? (
                <li>Buyers {stall.upgraded ? "paid" : "pay"} Buyer Protection on top: {buyerProtectionFormulaLabel(currency)}.</li>
              ) : null}
              {noHold ? (
                <>
                  <li>
                    Each payout goes to your Stripe account as soon as the buyer pays. If Stripe cannot take it then, we
                    try again every day.
                  </li>
                  <li>If you refund an order, its payout comes back out of your Stripe balance first.</li>
                </>
              ) : (
                <li>
                  {sellerEarlyPayoutRuleCopy({
                    // An upgraded store takes no new stall sales, so only say when the old ones are paid.
                    policy: stall.upgraded
                      ? data.earlyPayout?.eligible
                        ? "always"
                        : "never"
                      : (data.earlyPayout?.policy ?? "automatic"),
                    completedSales: data.earlyPayout?.completedSales ?? 0,
                  })}
                </li>
              )}
            </ul>
            {stall.buyerProtection !== false ? <p>{noHold ? BUYER_PROTECTION_NO_HOLD_NOTE : BUYER_PROTECTION_LEGAL_NOTE}</p> : null}
          </section>

          {data.sellerType === "trader" && !stall.upgraded ? (
            data.traderKind === "company" ? (
              <section className="pc-owner-card pc-owner-pay-card">
                <h2>Business seller verification</h2>
                <p>
                  {data.trader.verifiedAt
                    ? "Verified business seller. Your stall can accept orders."
                    : "Business sellers must submit business details for verification before selling."}
                </p>
                <form
                  className="pc-owner-biz"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveTraderDetails();
                  }}
                >
                  <label className="pc-owner-flabel">
                    <span>Registered business name</span>
                    <input type="text" className="pc-owner-input" value={bizName} autoComplete="off" onChange={(e) => setBizName(e.target.value)} />
                  </label>
                  <label className="pc-owner-flabel">
                    <span>Registered business address</span>
                    <input type="text" className="pc-owner-input" value={bizAddr} autoComplete="off" onChange={(e) => setBizAddr(e.target.value)} />
                  </label>
                  <label className="pc-owner-flabel">
                    <span>Company / registration number</span>
                    <input type="text" className="pc-owner-input" value={bizReg} autoComplete="off" onChange={(e) => setBizReg(e.target.value)} />
                  </label>
                  <button type="submit" className="pc-owner-btn is-primary" disabled={busy}>
                    Save business details
                  </button>
                </form>
              </section>
            ) : (
              <section className="pc-owner-card pc-owner-pay-card">
                <h2>Seller verification</h2>
                <p>
                  {data.trader.verifiedAt
                    ? "Verified through Stripe. Your stall is ready to accept orders."
                    : "Connect your bank through Stripe Express above and we will verify your stall automatically. No company number is required."}
                </p>
              </section>
            )
          ) : null}
        </div>
      )}
    </>
  );
}
