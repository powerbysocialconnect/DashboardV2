"use client";

import { useCallback, useEffect, useState } from "react";
import { StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall } from "@/components/stalls/useActiveStall";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import { BUYER_PROTECTION_LEGAL_NOTE, buyerProtectionFormulaLabel } from "@/lib/stalls/pricing";
import { TRACKED_AUTO_RELEASE_DAYS, UNTRACKED_AUTO_RELEASE_DAYS } from "@/lib/stalls/shipping";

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

  const load = useCallback(async () => {
    if (!stall.id) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-connect`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load payout details.");
      setData(json);
      setBizName(json.trader?.businessName || "");
      setBizAddr(json.trader?.businessAddress || "");
      setBizReg(json.trader?.registrationNumber || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load payout details.");
    } finally {
      setLoading(false);
    }
  }, [stall.id]);

  useEffect(() => {
    void load();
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

  return (
    <>
      <StallPageHead title="Payouts" badge={`${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`} />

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

      <div className="pc-sd-columns">
        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <h2>Stripe Connect Express</h2>
            {loading ? (
              <p className="pc-sd-hint">Checking payout account…</p>
            ) : data?.payoutsEnabled ? (
              <>
                <p className="pc-sd-hint">
                  Your bank account is connected ({data.countryCode} · {currency}). Released payouts transfer
                  directly to your Stripe Express account.
                </p>
                <button
                  type="button"
                  className="pc-sd-btn is-primary"
                  style={{ minHeight: 44 }}
                  disabled={busy}
                  onClick={() => void startConnect("dashboard")}
                >
                  Open Stripe Express dashboard
                </button>
              </>
            ) : (
              <>
                <p className="pc-sd-hint">
                  Connect your bank through Stripe Express so buyers can check out on your stall
                  {stall.buyerProtection !== false ? " and receive Buyer Protection" : ""}.
                </p>
                <button
                  type="button"
                  className="pc-sd-btn is-primary"
                  style={{ minHeight: 44 }}
                  disabled={busy}
                  onClick={() => void startConnect("onboard")}
                >
                  {data?.accountId ? "Continue bank setup" : "Connect your bank"}
                </button>
              </>
            )}
          </section>

          <section className="pc-sd-card">
            <h2>Payout summary</h2>
            <div className="pc-sd-grid-2" style={{ gap: 12, marginTop: 10 }}>
              <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--sd-border, #e5e7eb)" }}>
                <div className="pc-sd-hint" style={{ margin: 0 }}>Held</div>
                <strong style={{ fontSize: 20 }}>
                  {formatStallMoney(data?.balances.heldMinor ?? 0, currency)}
                </strong>
              </div>
              <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--sd-border, #e5e7eb)" }}>
                <div className="pc-sd-hint" style={{ margin: 0 }}>Released</div>
                <strong style={{ fontSize: 20 }}>
                  {formatStallMoney(data?.balances.releasedMinor ?? 0, currency)}
                </strong>
              </div>
              <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--sd-border, #e5e7eb)" }}>
                <div className="pc-sd-hint" style={{ margin: 0 }}>Frozen / disputed</div>
                <strong style={{ fontSize: 20 }}>
                  {formatStallMoney(data?.balances.frozenMinor ?? 0, currency)}
                </strong>
              </div>
              <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--sd-border, #e5e7eb)" }}>
                <div className="pc-sd-hint" style={{ margin: 0 }}>Seller fee</div>
                <strong style={{ fontSize: 20 }}>0%</strong>
              </div>
            </div>
          </section>

          {data?.sellerType === "trader" ? (
            <section className="pc-sd-card">
              <h2>
                {data.traderKind === "individual"
                  ? "Individual seller verification"
                  : data.traderKind === "company"
                    ? "Business seller verification"
                    : "Seller verification"}
              </h2>
              <p className="pc-sd-hint">
                {data.trader.verifiedAt
                  ? "Verified business seller. Your stall can accept orders."
                  : data.traderKind === "individual"
                    ? "Individual sellers must submit their details for verification before selling."
                    : data.traderKind === "company"
                      ? "Business sellers must submit business details for verification before selling."
                      : "Please submit your verification details before selling."}
              </p>
              <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                <label className="pc-sd-field">
                  <span>{data.traderKind === "individual" ? "Your name or trading name" : "Registered business name"}</span>
                  <input
                    type="text"
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    style={{ fontSize: 16, minHeight: 44 }}
                  />
                </label>
                <label className="pc-sd-field">
                  <span>{data.traderKind === "individual" ? "Address" : "Registered business address"}</span>
                  <input
                    type="text"
                    value={bizAddr}
                    onChange={(e) => setBizAddr(e.target.value)}
                    style={{ fontSize: 16, minHeight: 44 }}
                  />
                </label>
                <label className="pc-sd-field">
                  <span>
                    {data.traderKind === "individual"
                      ? "Tax / registration number"
                      : "Company / registration number"}
                  </span>
                  <input
                    type="text"
                    value={bizReg}
                    onChange={(e) => setBizReg(e.target.value)}
                    style={{ fontSize: 16, minHeight: 44 }}
                  />
                </label>
                <button
                  type="button"
                  className="pc-sd-btn is-primary"
                  style={{ minHeight: 44 }}
                  disabled={busy}
                  onClick={() => void saveTraderDetails()}
                >
                  Save {data.traderKind === "individual" ? "seller" : "business"} details
                </button>
              </div>
            </section>
          ) : null}
        </div>

        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <h2>How held payouts work</h2>
            <ul className="pc-sd-list">
              <li>You receive 100% of the item price and postage. Seller fee is 0%.</li>
              {stall.buyerProtection !== false ? (
                <li>Buyers pay Buyer Protection on top: {buyerProtectionFormulaLabel(currency)}.</li>
              ) : null}
              <li>
                Tracked: paid out when the buyer confirms, or {TRACKED_AUTO_RELEASE_DAYS} days after the
                expected delivery date. Untracked: paid out on &ldquo;All good&rdquo; or{" "}
                {UNTRACKED_AUTO_RELEASE_DAYS} days after dispatch.
              </li>
            </ul>
            {stall.buyerProtection !== false ? <p className="pc-sd-hint">{BUYER_PROTECTION_LEGAL_NOTE}</p> : null}
          </section>

          <section className="pc-sd-card">
            <h2>Recent payouts</h2>
            {(data?.payouts ?? []).length === 0 ? (
              <p className="pc-sd-hint">No stall payouts yet. Paid orders will appear here.</p>
            ) : (
              <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                {(data?.payouts ?? []).map((p) => (
                  <article
                    key={p.id}
                    style={{
                      border: "1px solid var(--sd-border, #e5e7eb)",
                      borderRadius: 12,
                      padding: 12,
                      display: "grid",
                      gap: 4,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong>{formatStallMoney(p.seller_payout_minor, p.currency || currency)}</strong>
                      <span className="pc-sd-badge">{p.payout_status}</span>
                    </div>
                    <p className="pc-sd-hint" style={{ margin: 0 }}>
                      Order #{p.id.slice(0, 8)} · {new Date(p.created_at).toLocaleDateString()}
                      {p.release_at && p.payout_status === "held"
                        ? ` · Releases ${new Date(p.release_at).toLocaleDateString()}`
                        : ""}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
