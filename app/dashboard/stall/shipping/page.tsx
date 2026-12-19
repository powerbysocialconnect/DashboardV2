"use client";

import { useCallback, useEffect, useState } from "react";
import { StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallSheet } from "@/components/stalls/StallSheet";
import { useActiveStall } from "@/components/stalls/useActiveStall";
import { currencySymbol, formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import {
  TRACKED_AUTO_RELEASE_DAYS,
  UNTRACKED_AUTO_RELEASE_DAYS,
  validateSellerShippingOption,
  type CountryCarrierSpec,
  type SellerShippingService,
  type ShippingCapOverride,
  type ShippingSpeed,
} from "@/lib/stalls/shipping";

interface LaunchCountryOption {
  countryCode: string;
  countryName: string;
  currency: StallCurrency;
  region: string;
}

export default function StallShippingPage() {
  const stall = useActiveStall();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);

  const [countries, setCountries] = useState<LaunchCountryOption[]>([]);
  const [countryCode, setCountryCode] = useState("GB");
  const [currency, setCurrency] = useState<StallCurrency>("GBP");
  const [countryCarriers, setCountryCarriers] = useState<CountryCarrierSpec | null>(null);
  const [capOverrides, setCapOverrides] = useState<ShippingCapOverride[]>([]);
  const [selectedServices, setSelectedServices] = useState<SellerShippingService[]>([]);
  const [freeOverMajor, setFreeOverMajor] = useState("");

  // "Other courier" bottom sheet state
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherCarrier, setOtherCarrier] = useState("");
  const [otherService, setOtherService] = useState("");
  const [otherSpeed, setOtherSpeed] = useState<ShippingSpeed>("Standard");
  const [otherTracked, setOtherTracked] = useState(true);
  const [otherPrice, setOtherPrice] = useState("4.50");
  const [otherError, setOtherError] = useState("");

  const loadForCountry = useCallback(
    async (targetCountry?: string) => {
      if (!stall.id) return;
      setLoading(true);
      setError("");
      try {
        const qs = targetCountry ? `?country=${encodeURIComponent(targetCountry)}` : "";
        const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-shipping${qs}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load shipping settings.");
        setCountries(data.launchCountries ?? []);
        const activeCountry = targetCountry || data.config?.countryCode || "GB";
        setCountryCode(activeCountry);
        setCurrency(data.carriers?.currency || data.config?.currency || "GBP");
        setCountryCarriers(data.carriers ?? null);
        setCapOverrides(data.capOverrides ?? []);
        if (!targetCountry) {
          setSelectedServices(data.config?.services ?? []);
          setFreeOverMajor(
            data.config?.freeOverMinor ? (data.config.freeOverMinor / 100).toFixed(2) : ""
          );
        } else {
          // Switching country resets selected services so sellers only offer domestic carriers for that country.
          setSelectedServices([]);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load shipping settings.");
      } finally {
        setLoading(false);
      }
    },
    [stall.id]
  );

  useEffect(() => {
    void loadForCountry();
  }, [loadForCountry]);

  const serviceId = (carrierName: string, serviceName: string) =>
    `${carrierName.toLowerCase()}::${serviceName.toLowerCase()}`.replace(/[^a-z0-9:_-]+/g, "-");

  function toggleCarrierService(
    carrierName: string,
    svc: { name: string; speed: ShippingSpeed; tracked: boolean; days: string; priceMin: number; priceMax: number }
  ) {
    const id = serviceId(carrierName, svc.name);
    setSelectedServices((prev) => {
      if (prev.some((s) => s.id === id)) {
        return prev.filter((s) => s.id !== id);
      }
      return [
        ...prev,
        {
          id,
          carrierName,
          serviceName: svc.name,
          speed: svc.speed,
          tracked: svc.tracked,
          priceMinor: Math.round(svc.priceMax * 100),
          days: svc.days,
        },
      ];
    });
  }

  function updateServicePrice(id: string, majorText: string) {
    const cleaned = majorText.replace(/[^0-9.]/g, "");
    const num = Number(cleaned);
    const minor = Number.isFinite(num) && num >= 0 ? Math.round(num * 100) : 0;
    setSelectedServices((prev) => prev.map((s) => (s.id === id ? { ...s, priceMinor: minor } : s)));
  }

  function addOtherCourier() {
    setOtherError("");
    const priceNum = Number(otherPrice);
    const priceMinor = Number.isFinite(priceNum) ? Math.round(priceNum * 100) : -1;
    const check = validateSellerShippingOption(
      countryCode,
      { carrierName: otherCarrier, serviceName: otherService, speed: otherSpeed, priceMinor },
      capOverrides
    );
    if (!check.ok) {
      setOtherError(check.error || "Check the courier details.");
      return;
    }
    const id = `other::${Date.now()}`;
    setSelectedServices((prev) => [
      ...prev,
      {
        id,
        carrierName: otherCarrier.trim(),
        serviceName: otherService.trim(),
        speed: otherSpeed,
        tracked: otherTracked,
        priceMinor,
        isOther: true,
      },
    ]);
    setOtherCarrier("");
    setOtherService("");
    setOtherPrice("4.50");
    setOtherOpen(false);
  }

  async function saveShipping() {
    if (!stall.id) return;
    setSaving(true);
    setError("");
    setSavedNotice("");
    setWarnings([]);
    try {
      const freeOverMinor = freeOverMajor.trim()
        ? Math.round(Number(freeOverMajor) * 100)
        : null;
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-shipping`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countryCode,
          freeOverMinor,
          services: selectedServices,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save shipping settings.");
      setWarnings(data.warnings ?? []);
      setSavedNotice("Shipping settings saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save shipping settings.");
    } finally {
      setSaving(false);
    }
  }

  const sym = currencySymbol(currency);

  return (
    <div style={{ paddingBottom: 96 }}>
      <StallPageHead
        title="Shipping"
        badge={`${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`}
        action={
          <button
            type="button"
            className="pc-sd-btn"
            style={{ minHeight: 44 }}
            onClick={() => setOtherOpen(true)}
          >
            + Add other courier
          </button>
        }
      />

      {error ? (
        <div className="pc-sd-card" role="alert" style={{ borderColor: "#dc2626", marginBottom: 16 }}>
          <p style={{ color: "#b91c1c", margin: 0 }}>{error}</p>
        </div>
      ) : null}

      {savedNotice ? (
        <div className="pc-sd-card" role="status" style={{ borderColor: "#16a34a", marginBottom: 16 }}>
          <p style={{ color: "#15803d", margin: 0 }}>{savedNotice}</p>
          {warnings.length > 0 ? (
            <ul className="pc-sd-list" style={{ marginTop: 8 }}>
              {warnings.map((w) => (
                <li key={w} style={{ color: "#b45309" }}>
                  {w}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <section className="pc-sd-card" style={{ marginBottom: 16 }}>
        <h2>Seller country &amp; currency</h2>
        <p className="pc-sd-hint">
          Your country sets your stall currency ({currency}) and domestic carriers. Items ship within your
          country only at launch.
        </p>
        <div className="pc-sd-grid-2" style={{ gap: 12, marginTop: 12 }}>
          <label className="pc-sd-field">
            <span>Country</span>
            <select
              value={countryCode}
              onChange={(e) => void loadForCountry(e.target.value)}
              style={{ fontSize: 16, minHeight: 44 }}
            >
              {countries.map((c) => (
                <option key={c.countryCode} value={c.countryCode}>
                  {c.countryName} ({c.currency})
                </option>
              ))}
            </select>
          </label>
          <label className="pc-sd-field">
            <span>Free Standard postage over ({sym}) — optional</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="e.g. 50.00"
              value={freeOverMajor}
              onChange={(e) => setFreeOverMajor(e.target.value)}
              style={{ fontSize: 16, minHeight: 44 }}
            />
          </label>
        </div>
        <p className="pc-sd-hint" style={{ marginTop: 10 }}>
          Tracked services release payouts {TRACKED_AUTO_RELEASE_DAYS} days after delivery (or when the buyer
          taps &ldquo;All good&rdquo;). Untracked services release on &ldquo;All good&rdquo; or{" "}
          {UNTRACKED_AUTO_RELEASE_DAYS} days after dispatch.
        </p>
      </section>

      {loading ? (
        <section className="pc-sd-card">
          <p className="pc-sd-hint">Loading carriers for {countryCode}…</p>
        </section>
      ) : (
        <>
          {(countryCarriers?.carriers ?? []).map((carrier) => (
            <section key={carrier.name} className="pc-sd-card" style={{ marginBottom: 16 }}>
              <h2>{carrier.name}</h2>
              <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
                {carrier.services.map((svc) => {
                  const id = serviceId(carrier.name, svc.name);
                  const active = selectedServices.find((s) => s.id === id);
                  const check = active
                    ? validateSellerShippingOption(countryCode, active, capOverrides)
                    : null;
                  return (
                    <div
                      key={id}
                      style={{
                        border: "1px solid var(--sd-border, #e5e7eb)",
                        borderRadius: 12,
                        padding: 12,
                        display: "grid",
                        gap: 8,
                      }}
                    >
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          minHeight: 44,
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(active)}
                          onChange={() => toggleCarrierService(carrier.name, svc)}
                          style={{ width: 20, height: 20, flexShrink: 0 }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>{svc.name}</div>
                          <div className="pc-sd-hint" style={{ margin: 0 }}>
                            {svc.speed} · {svc.tracked ? "Tracked" : "Untracked"} · {svc.days} · Suggested{" "}
                            {formatStallMoney(Math.round(svc.priceMin * 100), currency)}–
                            {formatStallMoney(Math.round(svc.priceMax * 100), currency)}
                          </div>
                        </div>
                      </label>

                      {active ? (
                        <div style={{ paddingLeft: 32 }}>
                          <label className="pc-sd-field" style={{ maxWidth: 220 }}>
                            <span>Your price ({sym})</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              defaultValue={(active.priceMinor / 100).toFixed(2)}
                              onBlur={(e) => updateServicePrice(id, e.target.value)}
                              onChange={(e) => updateServicePrice(id, e.target.value)}
                              style={{ fontSize: 16, minHeight: 44 }}
                            />
                          </label>
                          {check?.error ? (
                            <p style={{ color: "#b91c1c", fontSize: 13, margin: "6px 0 0" }}>
                              {check.error}
                            </p>
                          ) : check?.warning ? (
                            <p style={{ color: "#b45309", fontSize: 13, margin: "6px 0 0" }}>
                              {check.warning}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          {selectedServices.some((s) => s.isOther) ? (
            <section className="pc-sd-card" style={{ marginBottom: 16 }}>
              <h2>Other couriers</h2>
              <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                {selectedServices
                  .filter((s) => s.isOther)
                  .map((s) => (
                    <div
                      key={s.id}
                      style={{
                        border: "1px solid var(--sd-border, #e5e7eb)",
                        borderRadius: 12,
                        padding: 12,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <div>
                        <strong>
                          {s.carrierName} — {s.serviceName}
                        </strong>
                        <p className="pc-sd-hint" style={{ margin: 0 }}>
                          {s.speed} · {s.tracked ? "Tracked" : "Untracked"} ·{" "}
                          {formatStallMoney(s.priceMinor, currency)}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="pc-sd-btn"
                        style={{ minHeight: 44 }}
                        onClick={() => setSelectedServices((prev) => prev.filter((x) => x.id !== s.id))}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          ) : null}
        </>
      )}

      <div className="pc-sd-sticky-bar">
        <span className="pc-sd-hint" style={{ margin: 0 }}>
          {selectedServices.length} {selectedServices.length === 1 ? "service" : "services"} active
        </span>
        <button
          type="button"
          className="pc-sd-btn is-primary"
          disabled={saving || loading}
          onClick={() => void saveShipping()}
          style={{ minHeight: 44 }}
        >
          {saving ? "Saving…" : "Save shipping"}
        </button>
      </div>

      <StallSheet open={otherOpen} onClose={() => setOtherOpen(false)} title="Add other courier">
        <div style={{ display: "grid", gap: 12 }}>
          <label className="pc-sd-field">
            <span>Courier name</span>
            <input
              type="text"
              value={otherCarrier}
              onChange={(e) => setOtherCarrier(e.target.value)}
              placeholder="e.g. Local Cycle Courier"
              style={{ fontSize: 16, minHeight: 44 }}
            />
          </label>
          <label className="pc-sd-field">
            <span>Service name</span>
            <input
              type="text"
              value={otherService}
              onChange={(e) => setOtherService(e.target.value)}
              placeholder="e.g. Next-day tracked"
              style={{ fontSize: 16, minHeight: 44 }}
            />
          </label>
          <div className="pc-sd-grid-2" style={{ gap: 12 }}>
            <label className="pc-sd-field">
              <span>Speed</span>
              <select
                value={otherSpeed}
                onChange={(e) => setOtherSpeed(e.target.value as ShippingSpeed)}
                style={{ fontSize: 16, minHeight: 44 }}
              >
                <option value="Standard">Standard</option>
                <option value="Express">Express</option>
              </select>
            </label>
            <label className="pc-sd-field">
              <span>Price ({sym})</span>
              <input
                type="text"
                inputMode="decimal"
                value={otherPrice}
                onChange={(e) => setOtherPrice(e.target.value)}
                style={{ fontSize: 16, minHeight: 44 }}
              />
            </label>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44 }}>
            <input
              type="checkbox"
              checked={otherTracked}
              onChange={(e) => setOtherTracked(e.target.checked)}
              style={{ width: 20, height: 20 }}
            />
            <span>Tracked delivery (releases payout 2 days after delivery)</span>
          </label>
          {otherError ? <p style={{ color: "#b91c1c", margin: 0 }}>{otherError}</p> : null}
          <button
            type="button"
            className="pc-sd-btn is-primary"
            style={{ minHeight: 44 }}
            onClick={addOtherCourier}
          >
            Add service
          </button>
        </div>
      </StallSheet>
    </div>
  );
}
