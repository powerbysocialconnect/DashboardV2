"use client";

import { useCallback, useEffect, useState } from "react";
import { StallSheet } from "@/components/stalls/StallSheet";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import "@/components/stalls/stall-dashboard.css";

interface AdminOrderRow {
  id: string;
  created_at: string;
  total: number;
  currency: StallCurrency;
  seller_payout_minor: number;
  buyer_protection_fee_minor: number;
  payout_status: string;
  problem_reason: string | null;
  withdrawal_status: string | null;
}

interface AdminTraderRow {
  id: string;
  name: string;
  subdomain: string;
  country: string;
  trader_business_name: string | null;
  trader_business_address: string | null;
  trader_registration_number: string | null;
  trader_verified_at: string | null;
}

interface UsStateRow {
  stateCode: string;
  stateName: string;
  salesCents: number;
  orderCount: number;
  thresholdCents: number;
  thresholdOrders: number;
  taxEnabled: boolean;
  crossedThreshold: boolean;
}

interface CapRow {
  carrierName: string;
  serviceName: string;
  softCapMinor: number;
  hardCapMinor: number;
}

export default function AdminStallsMoneyPage() {
  const [tab, setTab] = useState<"orders" | "tax" | "caps">("orders");
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [traders, setTraders] = useState<AdminTraderRow[]>([]);
  const [states, setStates] = useState<UsStateRow[]>([]);
  const [capCountry, setCapCountry] = useState("GB");
  const [caps, setCaps] = useState<CapRow[]>([]);
  const [editCap, setEditCap] = useState<CapRow | null>(null);
  const [editSoft, setEditSoft] = useState("");
  const [editHard, setEditHard] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadOrders = useCallback(async () => {
    const res = await fetch("/api/admin/stalls/orders");
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Could not load admin orders.");
    setOrders(json.orders ?? []);
    setTraders(json.traders ?? []);
  }, []);

  const loadUsTax = useCallback(async () => {
    const res = await fetch("/api/admin/stalls/us-tax");
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Could not load US tax totals.");
    setStates(json.states ?? []);
  }, []);

  const loadCaps = useCallback(async (country: string) => {
    const res = await fetch(`/api/admin/stalls/shipping-caps?country=${encodeURIComponent(country)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Could not load shipping caps.");
    const overrides = new Map<string, { soft_cap_minor: number; hard_cap_minor: number }>();
    for (const o of json.overrides ?? []) {
      overrides.set(`${o.carrier_name}::${o.service_name}`, o);
    }
    const rows: CapRow[] = [];
    for (const c of json.country?.carriers ?? []) {
      for (const s of c.services ?? []) {
        const ov = overrides.get(`${c.name}::${s.name}`);
        const soft = ov ? ov.soft_cap_minor : Math.round(s.priceMax * 100);
        const hard = ov ? ov.hard_cap_minor : soft * 2;
        rows.push({ carrierName: c.name, serviceName: s.name, softCapMinor: soft, hardCapMinor: hard });
      }
    }
    setCaps(rows);
  }, []);

  useEffect(() => {
    setError("");
    void Promise.all([loadOrders(), loadUsTax(), loadCaps(capCountry)]).catch((e) =>
      setError(e instanceof Error ? e.message : "Could not load admin data.")
    );
  }, [loadOrders, loadUsTax, loadCaps, capCountry]);

  async function resolveOrder(action: "refund" | "release" | "verify_trader", id: string) {
    setError("");
    setNotice("");
    const res = await fetch("/api/admin/stalls/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        action === "verify_trader" ? { action, storeId: id } : { action, orderId: id }
      ),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || "Action failed.");
    setNotice("Updated.");
    await loadOrders();
  }

  async function toggleStateTax(st: UsStateRow) {
    setError("");
    const res = await fetch("/api/admin/stalls/us-tax", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stateCode: st.stateCode, taxEnabled: !st.taxEnabled }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || "Could not update US state tax.");
    await loadUsTax();
  }

  async function saveCap() {
    if (!editCap) return;
    setError("");
    const res = await fetch("/api/admin/stalls/shipping-caps", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        countryCode: capCountry,
        carrierName: editCap.carrierName,
        serviceName: editCap.serviceName,
        softCapMinor: Math.round(Number(editSoft) * 100),
        hardCapMinor: Math.round(Number(editHard) * 100),
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || "Could not save cap.");
    setEditCap(null);
    setNotice("Shipping cap saved.");
    await loadCaps(capCountry);
  }

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "20px 16px 64px" }}>
      <h1 style={{ fontSize: 24, margin: "0 0 12px" }}>Admin — Stalls Money, Tax &amp; Shipping Caps</h1>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <button
          type="button"
          className={`pc-sd-btn${tab === "orders" ? " is-primary" : ""}`}
          style={{ minHeight: 44 }}
          onClick={() => setTab("orders")}
        >
          Held / Frozen &amp; Traders
        </button>
        <button
          type="button"
          className={`pc-sd-btn${tab === "tax" ? " is-primary" : ""}`}
          style={{ minHeight: 44 }}
          onClick={() => setTab("tax")}
        >
          US State Tax Totals
        </button>
        <button
          type="button"
          className={`pc-sd-btn${tab === "caps" ? " is-primary" : ""}`}
          style={{ minHeight: 44 }}
          onClick={() => setTab("caps")}
        >
          Shipping Price Caps
        </button>
      </div>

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

      {tab === "orders" ? (
        <div style={{ display: "grid", gap: 16 }}>
          <section className="pc-sd-card">
            <h2>Frozen &amp; held stall orders</h2>
            {orders.length === 0 ? (
              <p className="pc-sd-hint">No frozen or held stall orders right now.</p>
            ) : (
              <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                {orders.map((o) => (
                  <article
                    key={o.id}
                    style={{ border: "1px solid var(--sd-border, #e5e7eb)", borderRadius: 12, padding: 12, display: "grid", gap: 8 }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong>Order #{o.id.slice(0, 8)}</strong>
                      <span className="pc-sd-badge">{o.payout_status === "dispute_lost" ? "Lost dispute" : o.payout_status}</span>
                    </div>
                    <p className="pc-sd-hint" style={{ margin: 0 }}>
                      Seller payout {formatStallMoney(o.seller_payout_minor, o.currency)} · Buyer Protection{" "}
                      {formatStallMoney(o.buyer_protection_fee_minor, o.currency)}
                    </p>
                    {o.problem_reason ? <p style={{ color: "#b91c1c", margin: 0 }}>{o.problem_reason}</p> : null}
                    {/* A lost dispute is finished: the buyer already has the money back through their bank. */}
                    {o.payout_status === "dispute_lost" ? null : (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="pc-sd-btn is-primary"
                          style={{ minHeight: 44 }}
                          onClick={() => void resolveOrder("refund", o.id)}
                        >
                          Refund 100% (incl. Buyer Protection)
                        </button>
                        <button
                          type="button"
                          className="pc-sd-btn"
                          style={{ minHeight: 44 }}
                          onClick={() => void resolveOrder("release", o.id)}
                        >
                          Release payout to seller
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="pc-sd-card">
            <h2>Trader business verification</h2>
            {traders.length === 0 ? (
              <p className="pc-sd-hint">No Trader stalls yet.</p>
            ) : (
              <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                {traders.map((t) => (
                  <article
                    key={t.id}
                    style={{ border: "1px solid var(--sd-border, #e5e7eb)", borderRadius: 12, padding: 12, display: "grid", gap: 6 }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong>{t.trader_business_name || t.name}</strong>
                      <span className="pc-sd-badge">{t.trader_verified_at ? "Verified" : "Pending"}</span>
                    </div>
                    <p className="pc-sd-hint" style={{ margin: 0 }}>
                      {t.subdomain} · {t.country || "GB"} · Reg: {t.trader_registration_number || "Not submitted"}
                    </p>
                    {!t.trader_verified_at ? (
                      <button
                        type="button"
                        className="pc-sd-btn is-primary"
                        style={{ minHeight: 44, justifySelf: "start" }}
                        onClick={() => void resolveOrder("verify_trader", t.id)}
                      >
                        Verify business seller
                      </button>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {tab === "tax" ? (
        <section className="pc-sd-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <h2>US Sales-Tax Running Totals (per state)</h2>
            <span className="pc-sd-badge is-neutral">Tracker only (not charged at checkout)</span>
          </div>
          <p className="pc-sd-hint">
            Tracker only (not charged at checkout) for launch. Monitor running US state stall sales against
            each state&apos;s economic nexus threshold.
          </p>
          <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            {states.map((st) => (
              <article
                key={st.stateCode}
                style={{
                  border: "1px solid var(--sd-border, #e5e7eb)",
                  borderRadius: 12,
                  padding: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <strong>
                    {st.stateName} ({st.stateCode})
                  </strong>
                  <p className="pc-sd-hint" style={{ margin: 0 }}>
                    {formatStallMoney(st.salesCents, "USD")} / {formatStallMoney(st.thresholdCents, "USD")} ·{" "}
                    {st.orderCount} / {st.thresholdOrders} orders
                    {st.crossedThreshold ? " · Threshold reached" : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className={`pc-sd-btn${st.taxEnabled ? " is-primary" : ""}`}
                  style={{ minHeight: 44 }}
                  onClick={() => void toggleStateTax(st)}
                >
                  {st.taxEnabled ? "Tax ON" : "Tax OFF"}
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {tab === "caps" ? (
        <section className="pc-sd-card">
          <h2>Shipping Price Caps</h2>
          <label className="pc-sd-field" style={{ maxWidth: 260, marginTop: 10 }}>
            <span>Country</span>
            <select
              value={capCountry}
              onChange={(e) => setCapCountry(e.target.value)}
              style={{ fontSize: 16, minHeight: 44 }}
            >
              <option value="GB">United Kingdom (GBP)</option>
              <option value="US">United States (USD)</option>
              <option value="DE">Germany (EUR)</option>
              <option value="FR">France (EUR)</option>
              <option value="NL">Netherlands (EUR)</option>
              <option value="ES">Spain (EUR)</option>
              <option value="IT">Italy (EUR)</option>
              <option value="PL">Poland (EUR)</option>
              <option value="IE">Ireland (EUR)</option>
            </select>
          </label>
          <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            {caps.map((c) => (
              <article
                key={`${c.carrierName}::${c.serviceName}`}
                style={{
                  border: "1px solid var(--sd-border, #e5e7eb)",
                  borderRadius: 12,
                  padding: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <strong>
                    {c.carrierName} — {c.serviceName}
                  </strong>
                  <p className="pc-sd-hint" style={{ margin: 0 }}>
                    Soft warning &gt; {(c.softCapMinor / 100).toFixed(2)} · Hard cap{" "}
                    {(c.hardCapMinor / 100).toFixed(2)}
                  </p>
                </div>
                <button
                  type="button"
                  className="pc-sd-btn"
                  style={{ minHeight: 44 }}
                  onClick={() => {
                    setEditCap(c);
                    setEditSoft((c.softCapMinor / 100).toFixed(2));
                    setEditHard((c.hardCapMinor / 100).toFixed(2));
                  }}
                >
                  Edit cap
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <StallSheet open={Boolean(editCap)} onClose={() => setEditCap(null)} title="Edit shipping cap">
        {editCap ? (
          <div style={{ display: "grid", gap: 12 }}>
            <p className="pc-sd-hint" style={{ margin: 0 }}>
              {editCap.carrierName} — {editCap.serviceName} ({capCountry})
            </p>
            <label className="pc-sd-field">
              <span>Soft warning above</span>
              <input
                type="text"
                inputMode="decimal"
                value={editSoft}
                onChange={(e) => setEditSoft(e.target.value)}
                style={{ fontSize: 16, minHeight: 44 }}
              />
            </label>
            <label className="pc-sd-field">
              <span>Hard cap (blocks save)</span>
              <input
                type="text"
                inputMode="decimal"
                value={editHard}
                onChange={(e) => setEditHard(e.target.value)}
                style={{ fontSize: 16, minHeight: 44 }}
              />
            </label>
            <button
              type="button"
              className="pc-sd-btn is-primary"
              style={{ minHeight: 44 }}
              onClick={() => void saveCap()}
            >
              Save cap
            </button>
          </div>
        ) : null}
      </StallSheet>
    </main>
  );
}
