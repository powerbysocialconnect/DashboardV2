"use client";

import { COUNTRY_LOCKED_MESSAGE } from "@/lib/stalls/countryLock";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MoreHorizontal, Plus } from "lucide-react";
import { ADMIN_ICON, AdminMenu, AdminMenuItem, AdminMenuSeparator } from "@/components/stalls/StallAdminMenu";
import { StallSelect } from "@/components/stalls/StallSelect";
import { StallSheet } from "@/components/stalls/StallSheet";
import { useActiveStall, useStallSay } from "@/components/stalls/useActiveStall";
import { currencySymbol, formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import {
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
  // The courier menu opens above its button on wide screens and below it on phones.
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setIsPhone(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  // After an upgrade the owner may have moved delivery into the store's own settings.
  const [ownerOnly, setOwnerOnly] = useState(false);

  const [countries, setCountries] = useState<LaunchCountryOption[]>([]);
  const [countryCode, setCountryCode] = useState("GB");
  const [countryLocked, setCountryLocked] = useState(false);
  const say = useStallSay();
  const [currency, setCurrency] = useState<StallCurrency>("GBP");
  const [countryCarriers, setCountryCarriers] = useState<CountryCarrierSpec | null>(null);
  const [capOverrides, setCapOverrides] = useState<ShippingCapOverride[]>([]);
  const [selectedServices, setSelectedServices] = useState<SellerShippingService[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [freeOverMajor, setFreeOverMajor] = useState("");
  const freeOffers = getStallPlanLimits(stall.planName).freePostageRules;

  // "Other courier" panel state. editingId is the courier being changed, or null when adding one.
  const [otherOpen, setOtherOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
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
        if (res.status === 403 && stall.upgraded) {
          setOwnerOnly(true);
          return;
        }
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
    [stall.id, stall.upgraded, syncDraftsFromServices]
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

  function openCourier(courier: SellerShippingService | null) {
    setOtherError("");
    setEditingId(courier?.id ?? null);
    setOtherCarrier(courier?.carrierName ?? "");
    setOtherService(courier?.serviceName ?? "");
    setOtherSpeed(courier?.speed ?? "Standard");
    setOtherTracked(courier?.tracked ?? true);
    setOtherPrice(courier ? (courier.priceMinor / 100).toFixed(2) : "4.50");
    setOtherDays(courier ? (courier.days ?? "") : "2–3 working days");
    setOtherOpen(true);
  }

  function saveCourier() {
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
    const next: SellerShippingService = {
      id: editingId ?? `other::${Date.now()}`,
      carrierName: otherCarrier.trim(),
      serviceName: otherService.trim(),
      speed: otherSpeed,
      tracked: otherTracked,
      priceMinor,
      days: otherDays.trim().slice(0, 60) || undefined,
      isOther: true,
    };
    setSelectedServices((prev) => (editingId ? prev.map((s) => (s.id === editingId ? next : s)) : [...prev, next]));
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

  const others = selectedServices.filter((s) => s.isOther);
  const note = (check: { error?: string; warning?: string } | null | undefined, id: string) =>
    check?.error ? (
      <p id={id} role="alert" className="pc-owner-ship-note is-error">
        {check.error}
      </p>
    ) : check?.warning ? (
      <p id={id} className="pc-owner-ship-note">
        {check.warning}
      </p>
    ) : null;

  if (ownerOnly) {
    return (
      <div className="pc-owner-ship">
        <div className="pc-owner-head is-plain">
          <div className="pc-owner-head-text">
            <h1>Shipping</h1>
          </div>
        </div>
        <p className="pc-owner-ship-hint" role="status">
          Delivery is set by the store owner.
        </p>
      </div>
    );
  }

  return (
    <div className="pc-owner-ship">
      <div className="pc-owner-head is-plain">
        <div className="pc-owner-head-text">
          <h1>Shipping</h1>
        </div>
        <button type="button" className="pc-owner-btn is-primary" disabled={loading} onClick={() => openCourier(null)}>
          <Plus {...ADMIN_ICON} aria-hidden="true" />
          <span>Add other courier</span>
        </button>
      </div>

      <div className="pc-owner-ship-pair">
        <section className="pc-owner-card pc-owner-ship-card">
          <h2>Seller country &amp; currency</h2>
          <div className="pc-owner-flabel">
            <span id="shipping-country">Country</span>
            <StallSelect
              labelledBy="shipping-country"
              value={countries.length ? countryCode : ""}
              disabled={countries.length === 0 || (countryLocked && countries.length <= 1)}
              onChange={(code) => {
                if (code && code !== countryCode) void loadForCountry(code);
              }}
              options={countries.map((c) => ({ value: c.countryCode, label: `${c.countryName} · ${c.currency}` }))}
            />
          </div>
          {countryLocked ? (
            <p className="pc-owner-ship-hint" role="status">
              {say(COUNTRY_LOCKED_MESSAGE)}
            </p>
          ) : null}
        </section>

        <section className="pc-owner-card pc-owner-ship-card">
          <h2>Free postage</h2>
          <label className="pc-owner-flabel">
            Free Standard postage over
            <input
              className="pc-owner-input"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder={`${sym}50.00`}
              value={freeOverMajor && /^\d/.test(freeOverMajor) ? `${sym}${freeOverMajor}` : freeOverMajor}
              disabled={!freeOffers}
              aria-describedby={freeOffers || stall.itemRoom ? undefined : "free-postage-hint"}
              onChange={(e) => setFreeOverMajor(e.target.value.replace(sym, ""))}
            />
          </label>
          {freeOffers || stall.itemRoom ? null : (
            <p id="free-postage-hint" className="pc-owner-ship-hint">
              <Link href="/dashboard/stall/plan">Free postage offers come with Plus and Pro</Link>
              {freeOverMajor ? ". Your saved amount comes back when you upgrade." : null}
            </p>
          )}
        </section>
      </div>

      {loading ? (
        <div role="status" aria-label="Loading couriers">
          {[0, 1].map((cardIdx) => (
            <section key={cardIdx} className="pc-owner-card pc-owner-ship-card is-carrier" aria-hidden="true">
              <div className="pc-sd-skel pc-sd-skel-title" />
              <div className="pc-sd-skel-list">
                {[0, 1, 2, 3].map((rowIdx) => (
                  <div key={rowIdx} className="pc-sd-skel-row">
                    <span className="pc-sd-skel pc-sd-skel-line" />
                    <span className="pc-sd-skel pc-sd-skel-input" />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        (countryCarriers?.carriers ?? []).map((carrier) => (
          <section key={carrier.name} className="pc-owner-card pc-owner-ship-card is-carrier">
            <h2>{carrier.name}</h2>
            <ul>
              {carrier.services.map((svc) => {
                const id = serviceId(carrier.name, svc.name);
                const active = selectedServices.find((s) => s.id === id);
                const check = active ? validationById.get(id) : null;
                const draft = active
                  ? (priceDrafts[id] ?? (active.priceMinor / 100).toFixed(2))
                  : ((svc.priceMin + svc.priceMax) / 2).toFixed(2);
                const noteId = `${id}-note`;
                return (
                  <li key={id}>
                    <div className="pc-owner-ship-row">
                      <label className="pc-owner-ship-check" title={`${svc.speed}, ${svc.tracked ? "tracked" : "untracked"}, ${svc.days}`}>
                        <input type="checkbox" checked={Boolean(active)} onChange={() => toggleCarrierService(carrier.name, svc)} />
                        <span>{svc.name}</span>
                      </label>
                      <input
                        className="pc-owner-input pc-owner-ship-price"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`${carrier.name} ${svc.name} price`}
                        disabled={!active}
                        value={draft ? `${sym}${draft}` : ""}
                        onChange={(e) => updateServicePrice(id, e.target.value)}
                        onBlur={() => formatDraftOnBlur(id)}
                        aria-invalid={check && !check.ok ? true : undefined}
                        aria-describedby={check?.error || check?.warning ? noteId : undefined}
                      />
                    </div>
                    {note(check, noteId)}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <section className="pc-owner-card pc-owner-ship-card is-others">
        <h2>Other couriers</h2>
        <p className="pc-owner-ship-hint">Add a courier if you offer a delivery service outside the listed carriers.</p>
        <button type="button" className="pc-owner-btn" disabled={loading} onClick={() => openCourier(null)}>
          <Plus {...ADMIN_ICON} aria-hidden="true" />
          <span>Add courier</span>
        </button>
        {others.length > 0 ? (
          <ul>
            {others.map((s) => (
              <li key={s.id}>
                <div className="pc-owner-ship-row">
                  <div className="pc-owner-ship-other">
                    <strong>{s.carrierName}</strong>
                    <span>{s.serviceName}</span>
                  </div>
                  <b>{formatStallMoney(s.priceMinor, currency)}</b>
                  <AdminMenu
                    label={`Actions for ${s.carrierName}`}
                    className="is-short"
                    side={isPhone ? "bottom" : "top"}
                    trigger={
                      <button type="button" className="pc-owner-icon-btn" aria-label={`Actions for ${s.carrierName}`}>
                        <MoreHorizontal {...ADMIN_ICON} aria-hidden="true" />
                      </button>
                    }
                  >
                    <AdminMenuItem onSelect={() => openCourier(s)}>Edit</AdminMenuItem>
                    <AdminMenuSeparator />
                    <AdminMenuItem danger onSelect={() => setSelectedServices((prev) => prev.filter((x) => x.id !== s.id))}>
                      Remove
                    </AdminMenuItem>
                  </AdminMenu>
                </div>
                {note(validationById.get(s.id), `${s.id}-note`)}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <div className="pc-owner-ship-save">
        <div aria-live="polite">
          {error ? (
            <p className="pc-owner-ship-note is-error">{error}</p>
          ) : invalidCount > 0 ? (
            <p className="pc-owner-ship-note is-error">
              {invalidCount} {invalidCount === 1 ? "price is" : "prices are"} over the limit.
            </p>
          ) : savedNotice ? (
            <p className="pc-owner-ship-note is-ok">{savedNotice}</p>
          ) : null}
          {warnings.map((w) => (
            <p key={w} className="pc-owner-ship-note">
              {w}
            </p>
          ))}
        </div>
        <button
          type="button"
          className="pc-owner-btn is-primary"
          disabled={saving || loading || invalidCount > 0}
          onClick={() => void saveShipping()}
        >
          {saving ? "Saving..." : "Save shipping"}
        </button>
      </div>

      <StallSheet
        variant="panel"
        open={otherOpen}
        onClose={() => setOtherOpen(false)}
        title={editingId ? "Edit courier" : "Add other courier"}
      >
        <form
          className="pc-owner-panel-body pc-owner-ship-form"
          onSubmit={(e) => {
            e.preventDefault();
            saveCourier();
          }}
        >
          <label className="pc-owner-flabel">
            Courier name
            <input
              className="pc-owner-input"
              autoComplete="off"
              value={otherCarrier}
              onChange={(e) => setOtherCarrier(e.target.value)}
              placeholder="Local Cycle Courier"
            />
          </label>
          <label className="pc-owner-flabel">
            Service name
            <input
              className="pc-owner-input"
              autoComplete="off"
              value={otherService}
              onChange={(e) => setOtherService(e.target.value)}
              placeholder="Next-day tracked"
            />
          </label>
          <div className="pc-owner-flabel">
            <span id="shipping-speed">Speed</span>
            <StallSelect
              labelledBy="shipping-speed"
              value={otherSpeed}
              onChange={(v) => setOtherSpeed(v as ShippingSpeed)}
              options={[
                { value: "Standard", label: "Standard" },
                { value: "Express", label: "Express" },
              ]}
            />
          </div>
          <label className="pc-owner-flabel">
            Price ({sym})
            <input
              className="pc-owner-input"
              inputMode="decimal"
              autoComplete="off"
              value={otherPrice}
              onChange={(e) => setOtherPrice(e.target.value)}
            />
          </label>
          <label className="pc-owner-flabel">
            Estimated delivery days
            <input
              className="pc-owner-input"
              autoComplete="off"
              value={otherDays}
              onChange={(e) => setOtherDays(e.target.value)}
              placeholder="2–3 working days"
            />
          </label>
          <label className="pc-owner-ship-check">
            <input type="checkbox" checked={otherTracked} onChange={(e) => setOtherTracked(e.target.checked)} />
            <span>Tracked delivery</span>
          </label>
          {note(otherError ? { error: otherError } : otherCheck, "shipping-courier-note")}
          <div className="pc-owner-panel-actions">
            <button type="submit" className="pc-owner-btn is-primary" disabled={Boolean(otherCheck && !otherCheck.ok)}>
              {editingId ? "Save courier" : "Add courier"}
            </button>
          </div>
        </form>
      </StallSheet>
    </div>
  );
}
