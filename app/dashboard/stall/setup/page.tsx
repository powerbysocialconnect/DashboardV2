"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { StallMessage } from "@/components/stalls/StallDashboardShell";
import { StallLinkField } from "@/components/stalls/StallLinkField";
import { StallCountryField, useBrowserCountry } from "@/components/stalls/StallCountryField";
import { StallPlaceField } from "@/components/stalls/StallPlaceField";
import {
  EMPTY_BUSINESS_CONTACT,
  StallSellerTypeFields,
  type StallSellerChoice,
} from "@/components/stalls/StallSellerTypeFields";
import { choiceToSellerPair } from "@/lib/stalls/sellerKind";
import { useDraft } from "@/components/stalls/useDraft";
import { switchActiveSite } from "@/lib/dashboard/activeStore";
import { parseStallPlanParam, STALL_PLAN_LIMITS } from "@/lib/stalls/plans";
import { getStallSetupThemes } from "@/lib/stalls/setupThemes";
import { normalizeStallSlug } from "@/lib/stalls/slug";
import { resolveDemoTheme } from "@/lib/stalls/demoStall";
import { parseStallThemeParam, pickSetupTheme, resolvePostSetupPath } from "@/lib/stalls/stallEntry";

const EMPTY_FORM = {
  name: "",
  slug: "",
  slugTouched: false,
  themeCode: "replay-rack",
  sellerChoice: "private" as StallSellerChoice | null,
  contact: EMPTY_BUSINESS_CONTACT,
  /** Empty until the seller picks one; the browser's region is used until then. */
  country: "",
  location: "",
};

interface StallQuota {
  count: number;
  limit: number;
  canCreate: boolean;
  isAdmin: boolean;
}

function StallSetup() {
  const wanted = parseStallPlanParam(useSearchParams()?.get("plan"));
  const themeParam = parseStallThemeParam(useSearchParams()?.get("theme") ?? null);
  const { value: form, update, markSaved } = useDraft("setup", EMPTY_FORM);
  const { name, slug, themeCode, contact, location } = form;
  // Backward compat for any older saved draft that only had `sellerType` (no silent default for "trader").
  const sellerChoice: StallSellerChoice | null =
    form.sellerChoice !== undefined
      ? form.sellerChoice
      : (form as { sellerType?: string }).sellerType === "trader"
        ? null
        : "private";
  const browserCountry = useBrowserCountry();
  const country = form.country || browserCountry;
  const [slugFree, setSlugFree] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quota, setQuota] = useState<StallQuota | null>(null);
  const onAvailable = useCallback((ok: boolean) => setSlugFree(ok), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/dashboard/stalls", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json && typeof json.limit === "number") {
          setQuota(json as StallQuota);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const themes = useMemo(
    () => getStallSetupThemes(wanted, { isAdmin: quota?.isAdmin === true }),
    [wanted, quota?.isAdmin]
  );

  const selectableCodes = useMemo(
    () => new Set(themes.filter((t) => t.selectable).map((t) => t.code)),
    [themes]
  );
  const fallbackThemeCode = themes.find((t) => t.selectable)?.code ?? "replay-rack";
  // A valid ?theme= from the demo wins for this visit; otherwise the saved choice, then the first selectable theme.
  const effectiveThemeCode =
    pickSetupTheme(themeParam, themes) ?? (selectableCodes.has(themeCode) ? themeCode : fallbackThemeCode);
  const resolvedThemeParam = themeParam ? resolveDemoTheme(themeParam) : null;
  const waitingTheme =
    resolvedThemeParam && !selectableCodes.has(resolvedThemeParam.code) ? resolvedThemeParam : null;
  const atStallLimit = quota !== null && !quota.canCreate;

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (atStallLimit) return;
    if (!sellerChoice) {
      setError("Choose whether you are an individual seller or a business.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const pair = choiceToSellerPair(sellerChoice);
      const res = await fetch("/api/dashboard/stalls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          themeCode: effectiveThemeCode,
          plan: wanted ?? "basic",
          sellerType: pair.seller_type,
          traderKind: pair.trader_kind,
          country,
          location,
          businessContact: pair.seller_type === "trader" ? contact : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "We could not create your stall. Please try again.");
        setSaving(false);
        return;
      }
      markSaved(EMPTY_FORM);
      // The new stall becomes the open site, so the next page always opens the stall just created.
      const nextPath = resolvePostSetupPath({
        wantedPlan: wanted,
        createdPlanName: json.store.current_plan_name,
        theme: waitingTheme?.code ?? null,
        isAdmin: quota?.isAdmin === true,
      });
      const problem = await switchActiveSite(json.store.id, nextPath);
      if (problem) {
        setError(`Your stall was created, but we could not open it: ${problem}`);
        setSaving(false);
      }
    } catch {
      setError("We could not reach the server. Please try again.");
      setSaving(false);
    }
  }

  return (
    <>
      <div className="pc-sd-title">
        <h1>Set up your stall</h1>
      </div>
      {atStallLimit ? (
        <div className="pc-sd-lock-note is-top" role="alert">
          You can have up to {quota.limit} stalls on one account, and you already have {quota.count}.{" "}
          <Link href="/dashboard" className="underline underline-offset-2">
            Back to your dashboard
          </Link>
        </div>
      ) : null}
      {!atStallLimit && wanted && wanted !== "basic" && !quota?.isAdmin ? (
        <div className="pc-sd-lock-note is-top">
          You chose {STALL_PLAN_LIMITS[wanted].shortLabel}. Set up your stall first, then confirm{" "}
          {STALL_PLAN_LIMITS[wanted].shortLabel} on the next page. You are not charged until you do.
        </div>
      ) : null}
      <form onSubmit={create} className="pc-sd-columns">
        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <h2>Name and link</h2>
            <div className="pc-sd-group">
              <label className="pc-sd-field">
                <span>Stall name</span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  disabled={atStallLimit}
                  value={name}
                  onChange={(e) => {
                    const next = e.target.value;
                    update(form.slugTouched ? { name: next } : { name: next, slug: normalizeStallSlug(next).slice(0, 32) });
                  }}
                />
              </label>
              <StallLinkField
                label="Your free stall link"
                value={slug}
                onChange={(next) => update({ slugTouched: true, slug: next })}
                onAvailable={onAvailable}
              />
              <StallCountryField
                value={country}
                disabled={atStallLimit}
                onChange={(code) => update({ country: code })}
              />
              <StallPlaceField
                label="Location (optional)"
                value={location}
                country={country}
                disabled={atStallLimit}
                onChange={(next) => update({ location: next })}
                placeholder="Start typing your town or city"
              />
            </div>
          </section>
          <StallSellerTypeFields
            sellerChoice={sellerChoice}
            contact={contact}
            onSellerChoice={(choice) => update({ sellerChoice: choice })}
            onContact={(next) => update({ contact: next })}
          />
        </div>
        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <h2>Pick a theme</h2>
            <p className="pc-sd-hint">
              {waitingTheme && wanted && wanted !== "basic" && !quota?.isAdmin
                ? `${waitingTheme.name} unlocks with ${STALL_PLAN_LIMITS[wanted].shortLabel}. Pick a free theme to start with.`
                : wanted && wanted !== "basic" && !quota?.isAdmin
                  ? `Start with any free starter theme below. ${STALL_PLAN_LIMITS[wanted].shortLabel} themes unlock as soon as you upgrade.`
                  : "You can change it later."}
            </p>
            <div className="pc-sd-themes" role="radiogroup" aria-label="Theme">
              {themes.map((theme) =>
                theme.selectable ? (
                  <label
                    key={theme.code}
                    className={`pc-sd-theme${effectiveThemeCode === theme.code ? " is-selected" : ""}`}
                  >
                    <img src={theme.previewSrc} alt={`${theme.name} stall preview`} />
                    <span>
                      <input
                        type="radio"
                        name="stall-theme"
                        disabled={atStallLimit}
                        checked={effectiveThemeCode === theme.code}
                        onChange={() => update({ themeCode: theme.code })}
                      />
                      {theme.name}
                      <small>{theme.description}</small>
                    </span>
                  </label>
                ) : (
                  <div
                    key={theme.code}
                    className="pc-sd-theme is-locked"
                    aria-disabled="true"
                  >
                    <div className="pc-sd-theme-media">
                      <img src={theme.previewSrc} alt={`${theme.name} stall preview`} />
                    </div>
                    <span>
                      <span className="pc-sd-theme-locked-tag">
                        <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Locked</span>
                      </span>
                      {theme.name}
                      <small>{theme.lockedReason ?? theme.description}</small>
                    </span>
                  </div>
                )
              )}
            </div>
          </section>
          <div className="pc-sd-savebar" data-save-bar>
            <StallMessage message={error ? { ok: false, text: error } : null} />
            <button
              type="submit"
              className="pc-sd-btn is-primary"
              disabled={saving || !slugFree || atStallLimit}
            >
              {saving ? "Creating your stall..." : "Create stall"}
            </button>
          </div>
        </div>
      </form>
    </>
  );
}

export default function StallSetupPage() {
  return (
    <Suspense fallback={null}>
      <StallSetup />
    </Suspense>
  );
}
