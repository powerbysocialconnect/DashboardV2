"use client";

import { COUNTRY_LOCKED_MESSAGE } from "@/lib/stalls/countryLock";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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

function parseMajorToMinor(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) : -1;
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
  const [countryLocked, setCountryLocked] = useState(false);
  const [currency, setCurrency] = useState<StallCurrency>("GBP");
  const [countryCarriers, setCountryCarriers] = useState<CountryCarrierSpec | null>(null);
  const [capOverrides, setCapOverrides] = useState<ShippingCapOverride[]>([]);
  const [selectedServices, setSelectedServices] = useState<SellerShippingService[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [freeOverMajor, setFreeOverMajor] = useState("");
  const freeOffers = getStallPlanLimits(stall.planName).freePostageRules;

  // "Other courier" bottom sheet state
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherCarrier, setOtherCarrier] = useState("");
  const [otherService, setOtherService] = useState("");
  const [otherSpeed, setOtherSpeed] = useState<ShippingSpeed>("Standard");
  const [otherTracked, setOtherTracked] = useState(true);
  const [otherPrice, setOtherPrice] = useState("4.50");
  const [otherDays, setOtherDays] = useState("2–3 working days");
  const [otherError, setOtherError] = useState("");

  const syncDraftsFromServices = useCallback((services: SellerShippingService[]) => {
    const drafts: Record<string, string> = {};
    for (const s of services) {
      drafts[s.id] = (s.priceMinor / 100).toFixed(2);
    }
    setPriceDrafts(drafts);
  }, []);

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
        setCountryLocked(data.countryLocked === true);
        const activeCountry = targetCountry || data.config?.countryCode || "GB";
        setCountryCode(activeCountry);
        setCurrency(data.carriers?.currency || data.config?.currency || "GBP");
        setCountryCarriers(data.carriers ?? null);
        setCapOverrides(data.capOverrides ?? []);
        if (!targetCountry) {
          const loadedServices: SellerShippingService[] = data.config?.services ?? [];
          setSelectedServices(loadedServices);
          syncDraftsFromServices(loadedServices);
          setFreeOverMajor(
            data.config?.freeOverMinor ? (data.config.freeOverMinor / 100).toFixed(2) : ""
          );
        } else {
          setSelectedServices([]);
          setPriceDrafts({});
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load shipping settings.");
      } finally {
        setLoading(false);
      }
    },
    [stall.id, syncDraftsFromServices]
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
    const exists = selectedServices.some((s) => s.id === id);
    if (exists) {
      setSelectedServices((prev) => prev.filter((s) => s.id !== id));
      setPriceDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    // Prefill with the midpoint of the suggested range; sellers can lower freely or raise within cap.
    const midMinor = Math.round(((svc.priceMin + svc.priceMax) / 2) * 100);
    setSelectedServices((prev) => [
      ...prev,
      {
        id,
        carrierName,
        serviceName: svc.name,
        speed: svc.speed,
        tracked: svc.tracked,
        priceMinor: midMinor,
        days: svc.days,
      },
    ]);
    setPriceDrafts((prev) => ({ ...prev, [id]: (midMinor / 100).toFixed(2) }));
  }

  function updateServicePrice(id: string, majorText: string) {
    const cleaned = majorText.replace(/[^0-9.]/g, "");
    setPriceDrafts((prev) => ({ ...prev, [id]: cleaned }));
    const minor = parseMajorToMinor(cleaned);
    setSelectedServices((prev) =>
      prev.map((s) => (s.id === id ? { ...s, priceMinor: minor } : s))
    );
  }

  function formatDraftOnBlur(id: string) {
    const svc = selectedServices.find((s) => s.id === id);
    if (!svc) return;
    if (svc.priceMinor >= 0) {
      setPriceDrafts((prev) => ({ ...prev, [id]: (svc.priceMinor / 100).toFixed(2) }));
    }
  }

  const validationById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof validateSellerShippingOption>>();
    for (const svc of selectedServices) {
      map.set(svc.id, validateSellerShippingOption(countryCode, svc, capOverrides));
    }
    return map;
  }, [selectedServices, countryCode, capOverrides]);

  const invalidCount = useMemo(() => {
    let count = 0;
    for (const check of validationById.values()) {
      if (!check.ok) count += 1;
    }
    return count;
  }, [validationById]);

  const otherCheck = useMemo(() => {
    const priceMinor = parseMajorToMinor(otherPrice);
    if (!otherCarrier.trim() && !otherService.trim()) return null;
    return validateSellerShippingOption(
      countryCode,
      {
        carrierName: otherCarrier.trim() || "Other",
        serviceName: otherService.trim() || "Service",
        speed: otherSpeed,
        priceMinor,
      },
      capOverrides
    );
  }, [countryCode, otherCarrier, otherService, otherSpeed, otherPrice, capOverrides]);

  function addOtherCourier() {
    setOtherError("");
    const priceMinor = parseMajorToMinor(otherPrice);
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
    const trimmedDays = otherDays.trim().slice(0, 60);
    setSelectedServices((prev) => [
      ...prev,
      {
        id,
        carrierName: otherCarrier.trim(),
        serviceName: otherService.trim(),
        speed: otherSpeed,
        tracked: otherTracked,
        priceMinor,
        days: trimmedDays || undefined,
        isOther: true,
      },
    ]);
    setPriceDrafts((prev) => ({ ...prev, [id]: (priceMinor / 100).toFixed(2) }));
    setOtherCarrier("");
    setOtherService("");
    setOtherPrice("4.50");
    setOtherDays("2–3 working days");
    setOtherOpen(false);
  }

  async function saveShipping() {
    if (!stall.id) return;
    if (invalidCount > 0) {
      setError("Fix the highlighted postage prices above the maximum cap before saving.");
      return;
    }
    // "£1,200.50" and "12,50" both read as money.
    const typed = freeOverMajor.replace(/[£$€\s]/g, "").replace(/,(\d{1,2})$/, ".$1").replace(/,/g, "");
    if (freeOffers && typed && !(Number(typed) >= 0)) {
      setError("Enter the free postage amount as a number, such as 50.00.");
      return;
    }
    setSaving(true);
    setError("");
    setSavedNotice("");
    setWarnings([]);
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-shipping`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countryCode,
          // Not sent on Basic: the saved amount stays for when the owner upgrades.
          ...(freeOffers ? { freeOverMinor: typed ? Math.round(Number(typed) * 100) : null } : {}),
          services: selectedServices,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.error === COUNTRY_LOCKED_MESSAGE) {
          setCountryLocked(true);
          return;
        }
        throw new Error(data.error || "Could not save shipping settings.");
      }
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
    <div>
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
          country only at launch. Tick any service below and set your own postage price.
        </p>
        <div className="pc-sd-grid-2" style={{ gap: 12, marginTop: 12 }}>
          <label className="pc-sd-field">
            <span>Country</span>
            <select
              value={countryCode}
              disabled={countryLocked && countries.length <= 1}
              aria-describedby={countryLocked ? "shipping-country-locked" : undefined}
              onChange={(e) => void loadForCountry(e.target.value)}
              style={{ fontSize: 16, minHeight: 44 }}
            >
              {countries.map((c) => (
                <option key={c.countryCode} value={c.countryCode}>
                  {c.countryName} ({c.currency})
                </option>
              ))}
            </select>
            {countryLocked ? (
              <span id="shipping-country-locked" className="pc-sd-hint" role="status">
                {COUNTRY_LOCKED_MESSAGE}
              </span>
            ) : null}
          </label>
        </div>
        <p className="pc-sd-hint" style={{ marginTop: 10 }}>
          Tracked services release payouts {TRACKED_AUTO_RELEASE_DAYS} days after delivery (or when the buyer
          taps &ldquo;All good&rdquo;). Untracked services release on &ldquo;All good&rdquo; or{" "}
          {UNTRACKED_AUTO_RELEASE_DAYS} days after dispatch.
        </p>
      </section>

      <section className={`pc-sd-card${freeOffers ? "" : " pc-sd-offer-locked"}`} style={{ marginBottom: 16 }}>
        <h2>Free postage</h2>
        <label className="pc-sd-field" style={{ maxWidth: 380, marginTop: 12 }}>
          <span>Free Standard postage when a buyer spends ({sym})</span>
          <input
            type="text"
            inputMode="decimal"
            placeholder="e.g. 50.00"
            value={freeOverMajor}
            disabled={!freeOffers}
            aria-describedby="free-postage-hint"
            onChange={(e) => setFreeOverMajor(e.target.value)}
            style={{ fontSize: 16, minHeight: 44 }}
          />
        </label>
        {freeOffers ? (
          <p id="free-postage-hint" className="pc-sd-hint" style={{ marginTop: 10 }}>
            Counts the items in the bag after any discount code. Express keeps its price. Leave empty for no offer. To
            give free postage on one item, open that item.
          </p>
        ) : (
          <p id="free-postage-hint" className="pc-sd-lock-note">
            <span>
              <Link href="/dashboard/stall/plan">Free postage offers come with Plus and Pro</Link>
              {freeOverMajor ? ". Your saved amount comes back when you upgrade." : null}
            </span>
          </p>
        )}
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
                  const check = active ? validationById.get(id) ?? null : null;
                  const draftVal = priceDrafts[id] ?? (active ? (active.priceMinor / 100).toFixed(2) : "");
                  return (
                    <div
                      key={id}
                      style={{
                        border: `1px solid ${
                          check && !check.ok
                            ? "#dc2626"
                            : active
                            ? "#171715"
                            : "var(--sd-border, #e5e7eb)"
                        }`,
                        borderRadius: 12,
                        padding: 12,
                        display: "grid",
                        gap: 10,
                        background: active ? "#fcfbfa" : "#ffffff",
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
                          <div style={{ fontWeight: 650 }}>{svc.name}</div>
                          <div className="pc-sd-hint" style={{ margin: 0 }}>
                            {svc.speed} · {svc.tracked ? "Tracked" : "Untracked"} · {svc.days} · Suggested{" "}
                            {formatStallMoney(Math.round(svc.priceMin * 100), currency)}–
                            {formatStallMoney(Math.round(svc.priceMax * 100), currency)}
                          </div>
                        </div>
                      </label>

                      {active ? (
                        <div style={{ paddingLeft: 32, display: "grid", gap: 6 }}>
                          <label className="pc-sd-field" style={{ maxWidth: 220, margin: 0 }}>
                            <span>Your price ({sym})</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={draftVal}
                              onChange={(e) => updateServicePrice(id, e.target.value)}
                              onBlur={() => formatDraftOnBlur(id)}
                              aria-invalid={check && !check.ok ? true : undefined}
                              style={{
                                fontSize: 16,
                                minHeight: 44,
                                borderColor: check && !check.ok ? "#dc2626" : undefined,
                              }}
                            />
                          </label>
                          {check?.error ? (
                            <p role="alert" style={{ color: "#b91c1c", fontSize: 13, margin: 0, fontWeight: 600 }}>
                              {check.error}
                            </p>
                          ) : check?.warning ? (
                            <p style={{ color: "#b45309", fontSize: 13, margin: 0, fontWeight: 550 }}>
                              {check.warning}
                            </p>
                          ) : (
                            <p className="pc-sd-hint" style={{ margin: 0 }}>
                              You can charge less (or {formatStallMoney(0, currency)} for free postage). Max cap{" "}
                              {formatStallMoney(check?.hardCapMinor ?? Math.round(svc.priceMax * 200), currency)}.
                            </p>
                          )}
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
              <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
                {selectedServices
                  .filter((s) => s.isOther)
                  .map((s) => {
                    const check = validationById.get(s.id) ?? null;
                    const draftVal = priceDrafts[s.id] ?? (s.priceMinor / 100).toFixed(2);
                    return (
                      <div
                        key={s.id}
                        style={{
                          border: `1px solid ${check && !check.ok ? "#dc2626" : "var(--sd-border, #e5e7eb)"}`,
                          borderRadius: 12,
                          padding: 12,
                          display: "grid",
                          gap: 10,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            gap: 12,
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <strong>
                              {s.carrierName} — {s.serviceName}
                            </strong>
                            <p className="pc-sd-hint" style={{ margin: 0 }}>
                              {s.speed} · {s.tracked ? "Tracked" : "Untracked"}
                              {s.days ? ` · ${s.days}` : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            className="pc-sd-btn"
                            style={{ minHeight: 44, flexShrink: 0 }}
                            onClick={() => {
                              setSelectedServices((prev) => prev.filter((x) => x.id !== s.id));
                              setPriceDrafts((prev) => {
                                const next = { ...prev };
                                delete next[s.id];
                                return next;
                              });
                            }}
                          >
                            Remove
                          </button>
                        </div>
                        <div style={{ display: "grid", gap: 6 }}>
                          <label className="pc-sd-field" style={{ maxWidth: 220, margin: 0 }}>
                            <span>Your price ({sym})</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={draftVal}
                              onChange={(e) => updateServicePrice(s.id, e.target.value)}
                              onBlur={() => formatDraftOnBlur(s.id)}
                              aria-invalid={check && !check.ok ? true : undefined}
                              style={{
                                fontSize: 16,
                                minHeight: 44,
                                borderColor: check && !check.ok ? "#dc2626" : undefined,
                              }}
                            />
                          </label>
                          {check?.error ? (
                            <p role="alert" style={{ color: "#b91c1c", fontSize: 13, margin: 0, fontWeight: 600 }}>
                              {check.error}
                            </p>
                          ) : check?.warning ? (
                            <p style={{ color: "#b45309", fontSize: 13, margin: 0, fontWeight: 550 }}>
                              {check.warning}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>
          ) : null}
        </>
      )}

      <div className="pc-sd-savebar is-row" data-save-bar>
        <span className="pc-sd-hint" style={{ margin: 0, color: invalidCount > 0 ? "#b91c1c" : undefined }}>
          {invalidCount > 0
            ? `${invalidCount} ${invalidCount === 1 ? "price" : "prices"} over cap`
            : `${selectedServices.length} ${selectedServices.length === 1 ? "service" : "services"} active`}
        </span>
        <button
          type="button"
          className="pc-sd-btn is-primary"
          disabled={saving || loading || invalidCount > 0}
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
          <label className="pc-sd-field">
            <span>Estimated delivery days</span>
            <input
              type="text"
              value={otherDays}
              onChange={(e) => setOtherDays(e.target.value)}
              placeholder="e.g. 2–3 working days"
              style={{ fontSize: 16, minHeight: 44 }}
            />
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44 }}>
            <input
              type="checkbox"
              checked={otherTracked}
              onChange={(e) => setOtherTracked(e.target.checked)}
              style={{ width: 20, height: 20 }}
            />
            <span>Tracked delivery (releases payout 2 days after delivery)</span>
          </label>
          {otherError ? (
            <p role="alert" style={{ color: "#b91c1c", fontSize: 13, margin: 0, fontWeight: 600 }}>
              {otherError}
            </p>
          ) : otherCheck?.error ? (
            <p role="alert" style={{ color: "#b91c1c", fontSize: 13, margin: 0, fontWeight: 600 }}>
              {otherCheck.error}
            </p>
          ) : otherCheck?.warning ? (
            <p style={{ color: "#b45309", fontSize: 13, margin: 0, fontWeight: 550 }}>
              {otherCheck.warning}
            </p>
          ) : null}
          <button
            type="button"
            className="pc-sd-btn is-primary"
            style={{ minHeight: 44 }}
            disabled={Boolean(otherCheck && !otherCheck.ok)}
            onClick={addOtherCourier}
          >
            Add service
          </button>
        </div>
      </StallSheet>
    </div>
  );
}
