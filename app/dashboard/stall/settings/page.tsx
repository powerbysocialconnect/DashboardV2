"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { StallLoadState, StallMessage, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallLinkField } from "@/components/stalls/StallLinkField";
import { StallCountryField } from "@/components/stalls/StallCountryField";
import { StallPlaceField } from "@/components/stalls/StallPlaceField";
import { COUNTRY_LOCKED_MESSAGE } from "@/lib/stalls/countryLock";
import { parseKnownCountry, parseStallCountry } from "@/lib/stalls/places/countries";
import {
  EMPTY_BUSINESS_CONTACT,
  StallSellerTypeFields,
  type StallSellerChoice,
} from "@/components/stalls/StallSellerTypeFields";
import { choiceToSellerPair, sellerPairToChoice } from "@/lib/stalls/sellerKind";
import { useActiveStall, useStallData, type ActiveStall } from "@/components/stalls/useActiveStall";
import { ReturnDaysSetting } from "@/components/issues/ReturnDaysSetting";
import { StallConfirm } from "@/components/stalls/StallSheet";
import { useDraft } from "@/components/stalls/useDraft";
import type { StallBusinessContact } from "@/lib/stalls/businessContact";
import { getStallPlanLimits } from "@/lib/stalls/plans";

type StoreSettings = {
  name: string | null;
  subdomain: string | null;
  stall_open: boolean | null;
  stall_location: string | null;
  country: string | null;
  stall_bio: string | null;
  seller_type: string | null;
  trader_kind?: string | null;
  business_contact: Partial<StallBusinessContact> | null;
};

function SettingsForm({ stall, saved, countryLocked }: { stall: ActiveStall; saved: StoreSettings; countryLocked: boolean }) {
  const [savedLink, setSavedLink] = useState(saved.subdomain ?? "");
  const draft = useDraft(`settings:${stall.id}`, {
    name: saved.name ?? "",
    subdomain: saved.subdomain ?? "",
    open: saved.stall_open !== false,
    country: parseKnownCountry(saved.country) ?? "",
    location: saved.stall_location ?? "",
    bio: saved.stall_bio ?? "",
    sellerChoice: sellerPairToChoice(saved.seller_type, saved.trader_kind) as StallSellerChoice | null,
    contact: { ...EMPTY_BUSINESS_CONTACT, ...saved.business_contact } as StallBusinessContact,
  });
  const { value: form, update: set } = draft;
  const [askLink, setAskLink] = useState(false);
  const [linkFree, setLinkFree] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const onAvailable = useCallback((ok: boolean) => setLinkFree(ok), []);
  const linkChanged = form.subdomain !== savedLink;

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          ...(linkChanged && !stall.coOwner ? { subdomain: form.subdomain } : {}),
          stall_open: form.open,
          // An older, unsupported country is left as saved until the seller picks a supported one.
          ...(!countryLocked && parseStallCountry(form.country) ? { country: form.country } : {}),
          stall_location: form.location,
          stall_bio: form.bio,
          ...(stall.coOwner
            ? {}
            : form.sellerChoice
              ? (() => {
                  const pair = choiceToSellerPair(form.sellerChoice);
                  return {
                    seller_type: pair.seller_type,
                    trader_kind: pair.trader_kind,
                    business_contact: pair.seller_type === "trader" ? form.contact : null,
                  };
                })()
              : {
                  seller_type: "trader",
                  trader_kind: null,
                  business_contact: form.contact,
                }),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setSavedLink(form.subdomain);
        draft.markSaved(form);
      }
      setMessage({ ok: res.ok, text: res.ok ? "Settings saved." : json.error || "We could not save your settings." });
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. Your changes are kept on this device." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="pc-sd-columns"
      onSubmit={(event) => {
        event.preventDefault();
        if (linkChanged && savedLink) setAskLink(true);
        else void save();
      }}
    >
      <div className="pc-sd-column">
        <section className="pc-sd-card">
          <h2>Stall details</h2>
          <div className="pc-sd-group">
            <label className="pc-sd-field">
              <span>Stall name</span>
              <input value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} required />
            </label>
            {stall.coOwner ? null : (
              <StallLinkField
                label="Free stall link"
                value={form.subdomain}
                current={savedLink}
                onChange={(subdomain) => set({ subdomain })}
                onAvailable={onAvailable}
              />
            )}
            <StallCountryField
              value={form.country}
              required={false}
              lockedNote={countryLocked ? COUNTRY_LOCKED_MESSAGE : undefined}
              onChange={(code) => set({ country: code })}
              hint="Postage, carriers and currency are set on the Shipping page."
            />
            <StallPlaceField
              label="Location"
              value={form.location}
              country={parseStallCountry(form.country) ?? (form.country ? "" : "GB")}
              onChange={(location) => set({ location })}
              placeholder="Start typing your town or city"
            />
            <label className="pc-sd-field">
              <span>Short bio</span>
              <textarea value={form.bio} maxLength={400} onChange={(e) => set({ bio: e.target.value })} />
            </label>
            <label className="pc-sd-toggle">
              <span>
                Stall is open
                <small>Turn this off to show a Closed badge while you are away.</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={form.open}
                onChange={(e) => set({ open: e.target.checked })}
              />
            </label>
            <p className="pc-sd-hint">
              Your banner, profile photo and stall text are in <Link href="/dashboard/theme/editor">your design</Link>.
            </p>
          </div>
        </section>
      </div>
      <div className="pc-sd-column">
        {stall.coOwner ? null : (
          <StallSellerTypeFields
            sellerChoice={form.sellerChoice}
            contact={form.contact}
            onSellerChoice={(sellerChoice) => set({ sellerChoice })}
            onContact={(contact) => set({ contact })}
          />
        )}
        <section className="pc-sd-card">
          <h2>Returns</h2>
          <p className="pc-sd-hint">How long buyers can send an order back because they changed their mind.</p>
          <ReturnDaysSetting storeId={stall.id} />
        </section>
        <div className="pc-sd-savebar" data-save-bar>
          <StallMessage message={message} />
          <button
            type="submit"
            className="pc-sd-btn is-primary"
            disabled={saving || !draft.dirty || (linkChanged && !linkFree)}
          >
            {saving ? "Saving..." : "Save settings"}
          </button>
        </div>
      </div>
      <StallConfirm
        open={askLink}
        title="Change your link?"
        body={`${savedLink}.pixeocommerce.com will stop working, also on printed QR codes.`}
        confirmLabel="Change link"
        onClose={() => setAskLink(false)}
        onConfirm={() => void save()}
      />
    </form>
  );
}

export default function StallSettingsPage() {
  const stall = useActiveStall();
  const { data, error, reload } = useStallData<{ store: StoreSettings; countryLocked?: boolean }>(stall.id, "stall-settings");
  return (
    <>
      <StallPageHead title="Settings" badge={`${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`} />
      {data ? <SettingsForm stall={stall} saved={data.store} countryLocked={data.countryLocked === true} /> : <StallLoadState error={error} onRetry={reload} />}
    </>
  );
}
