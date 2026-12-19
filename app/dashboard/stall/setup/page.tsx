"use client";

import { Suspense, useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { StallMessage } from "@/components/stalls/StallDashboardShell";
import { StallLinkField } from "@/components/stalls/StallLinkField";
import {
  EMPTY_BUSINESS_CONTACT,
  StallSellerTypeFields,
  type StallSellerType,
} from "@/components/stalls/StallSellerTypeFields";
import { useDraft } from "@/components/stalls/useDraft";
import { switchActiveSite } from "@/lib/dashboard/activeStore";
import { parseStallPlanParam, STALL_PLAN_LIMITS } from "@/lib/stalls/plans";
import { normalizeStallSlug } from "@/lib/stalls/slug";

const THEMES = [
  { code: "replay-rack", name: "Replay Rack", note: "Light and blue. Good for clothes and resellers." },
  { code: "static-fm", name: "Static FM", note: "Dark and warm. Good for music and merch." },
] as const;

const EMPTY_FORM = {
  name: "",
  slug: "",
  slugTouched: false,
  themeCode: THEMES[0].code as (typeof THEMES)[number]["code"],
  sellerType: "private" as StallSellerType,
  contact: EMPTY_BUSINESS_CONTACT,
  location: "",
};

function StallSetup() {
  const wanted = parseStallPlanParam(useSearchParams()?.get("plan"));
  const { value: form, update, markSaved } = useDraft("setup", EMPTY_FORM);
  const { name, slug, themeCode, sellerType, contact, location } = form;
  const [slugFree, setSlugFree] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onAvailable = useCallback((ok: boolean) => setSlugFree(ok), []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard/stalls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          themeCode,
          plan: wanted ?? "basic",
          sellerType,
          location,
          businessContact: sellerType === "trader" ? contact : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "We could not create your stall. Please try again.");
        setSaving(false);
        return;
      }
      markSaved(EMPTY_FORM);
      // The new stall becomes the open site, so the first item cannot land on another one.
      const problem = await switchActiveSite(json.store.id, "/dashboard/stall/items/new");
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
      {wanted && wanted !== "basic" ? (
        <div className="pc-sd-lock-note is-top">
          You chose {STALL_PLAN_LIMITS[wanted].shortLabel}. Paid plans cannot be bought yet, so your stall starts on
          Basic for free. You can move up from your dashboard once they open.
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
              <label className="pc-sd-field">
                <span>Location (optional)</span>
                <input
                  type="text"
                  maxLength={80}
                  value={location}
                  onChange={(e) => update({ location: e.target.value })}
                  placeholder="Town or area, such as East London, UK"
                />
              </label>
            </div>
          </section>
          <StallSellerTypeFields
            sellerType={sellerType}
            contact={contact}
            onSellerType={(type) => update({ sellerType: type })}
            onContact={(next) => update({ contact: next })}
          />
        </div>
        <div className="pc-sd-column">
          <section className="pc-sd-card">
            <h2>Pick a theme</h2>
            <p className="pc-sd-hint">You can change it later.</p>
            <div className="pc-sd-themes" role="radiogroup" aria-label="Theme">
              {THEMES.map((theme) => (
                <label
                  key={theme.code}
                  className={`pc-sd-theme${themeCode === theme.code ? " is-selected" : ""}`}
                >
                  <img src={`/themes/${theme.code}/preview.png`} alt="" />
                  <span>
                    <input
                      type="radio"
                      name="stall-theme"
                      checked={themeCode === theme.code}
                      onChange={() => update({ themeCode: theme.code })}
                    />
                    {theme.name}
                    <small>{theme.note}</small>
                  </span>
                </label>
              ))}
            </div>
          </section>
          <div className="pc-sd-savebar" data-save-bar>
            <StallMessage message={error ? { ok: false, text: error } : null} />
            <button type="submit" className="pc-sd-btn is-primary" disabled={saving || !slugFree}>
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
