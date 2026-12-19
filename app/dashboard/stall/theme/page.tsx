"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StallLoadState, StallMessage, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallConfirm } from "@/components/stalls/StallSheet";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import { getThemeByCode } from "@/lib/themes/registry";

interface ShopTheme {
  code: string;
  kind: "starter" | "paid" | "pro_only";
  state: "current" | "starter" | "owned" | "included" | "buy" | "pro_only" | "unknown";
  allowed: boolean;
  freeOn: "Plus" | "Pro" | null;
  priceLabel: string | null;
  buyable: boolean;
}

interface Shop {
  currency: string;
  tier: "basic" | "plus" | "pro";
  currentCode: string | null;
  themes: ShopTheme[];
}

/** Names for catalogue themes whose design is not in this build yet. */
const FALLBACK_NAMES: Record<string, string> = {
  "mochi-cat": "Mochi Cat",
  "editorial-lookbook": "Editorial Lookbook",
};

function stateNote(theme: ShopTheme) {
  switch (theme.state) {
    case "owned":
      return "Bought. Yours to keep.";
    case "included":
      return "Included in your plan.";
    case "starter":
      return "Free for everyone.";
    case "pro_only":
      return "Only on Stall Pro.";
    case "buy":
      return theme.freeOn ? `Buy once, or get it free on Stall ${theme.freeOn}.` : "Buy once, yours to keep.";
    default:
      return "";
  }
}

export default function StallThemePage() {
  const stall = useActiveStall();
  const limits = getStallPlanLimits(stall.planName);
  const { data: branding, error, reload } = useStallData<{ themeCode: string | null }>(stall.id, "branding");
  const [shop, setShop] = useState<Shop | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [wanted, setWanted] = useState<{ code: string; name: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const loadShop = useCallback(async () => {
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-themes`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "We could not load the themes.");
      setShop(json as Shop);
      setShopError(null);
    } catch (err) {
      setShopError(err instanceof Error ? err.message : "We could not load the themes.");
    }
  }, [stall.id]);

  useEffect(() => {
    void loadShop();
    const params = new URLSearchParams(window.location.search);
    if (params.get("bought")) setMessage({ ok: true, text: "Thank you. Your theme will show as bought in a moment." });
    if (params.get("cancelled")) setMessage({ ok: false, text: "Checkout was cancelled. You were not charged." });
  }, [loadShop]);

  const currentCode = branding?.themeCode ?? shop?.currentCode ?? "replay-rack";

  async function activate(theme: { code: string; name: string }) {
    setBusy(theme.code);
    setMessage(null);
    try {
      const res = await fetch("/api/dashboard/store/theme", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeCode: theme.code, storeId: stall.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) await Promise.all([reload(), loadShop()]);
      setMessage({
        ok: res.ok,
        text: res.ok ? `${theme.name} is on your stall.` : json.error || "We could not change the theme.",
      });
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. Your theme did not change." });
    } finally {
      setBusy(null);
    }
  }

  async function buy(code: string) {
    setBusy(code);
    setMessage(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/stall-themes/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeCode: code }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.url) {
        window.location.assign(json.url);
        return;
      }
      setMessage({ ok: false, text: json.error || "We could not start checkout. You were not charged." });
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. You were not charged." });
    }
    setBusy(null);
  }

  const themes = [...(shop?.themes ?? [])].sort(
    (a, b) => Number(b.code === currentCode) - Number(a.code === currentCode)
  );

  return (
    <>
      <StallPageHead title="Theme" badge={`${stall.name} · ${limits.shortLabel}`} />
      <StallMessage message={message} />
      {!shop || !branding ? (
        <StallLoadState error={shopError || error} onRetry={() => void Promise.all([reload(), loadShop()])} />
      ) : (
        <div className="pc-sd-plans">
          {themes.map((theme) => {
            const def = getThemeByCode(theme.code);
            const name = def?.name ?? FALLBACK_NAMES[theme.code] ?? theme.code;
            const current = theme.code === currentCode;
            const working = busy === theme.code;
            return (
              <section key={theme.code} className={`pc-sd-card pc-sd-theme-card${current ? " is-wanted" : ""}`}>
                {def ? (
                  <img src={`/themes/${theme.code}/preview.png`} alt={`${name} on a phone`} />
                ) : (
                  <div className="pc-sd-theme-soon" aria-hidden="true">
                    {name.slice(0, 1)}
                  </div>
                )}
                <div>
                  <div className="pc-sd-feature-head">
                    <h2>{name}</h2>
                    {current ? (
                      <span className="pc-sd-badge is-ok">On your stall</span>
                    ) : theme.state === "buy" && theme.priceLabel ? (
                      <span className="pc-sd-badge">{theme.priceLabel}</span>
                    ) : theme.state === "pro_only" ? (
                      <span className="pc-sd-badge">Pro</span>
                    ) : null}
                  </div>
                  <p className="pc-sd-hint">{def?.description ?? ""}</p>
                  <p className="pc-sd-hint">{stateNote(theme)}</p>
                  <div className="pc-sd-row">
                    {current ? (
                      <Link href="/dashboard/theme/editor" className="pc-sd-btn is-primary">
                        Edit my design
                      </Link>
                    ) : theme.allowed ? (
                      <button type="button" className="pc-sd-btn is-primary" disabled={busy !== null} onClick={() => setWanted({ code: theme.code, name })}>
                        Use this theme
                      </button>
                    ) : theme.state === "pro_only" ? (
                      <Link href="/dashboard/stall/plan?plan=pro" className="pc-sd-btn is-primary">
                        Get it on Pro
                      </Link>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="pc-sd-btn is-primary"
                          disabled={busy !== null || !theme.buyable}
                          onClick={() => void buy(theme.code)}
                        >
                          {working ? "Opening checkout..." : theme.priceLabel ? `Buy for ${theme.priceLabel}` : "Buy this theme"}
                        </button>
                        {theme.freeOn === "Plus" ? (
                          <Link href="/dashboard/stall/plan?plan=plus" className="pc-sd-btn">
                            Get it free on Plus
                          </Link>
                        ) : null}
                      </>
                    )}
                    {def && !current ? (
                      <a className="pc-sd-btn" href={`/theme-preview/${theme.code}?showcase=1`} target="_blank" rel="noopener noreferrer">
                        Preview
                      </a>
                    ) : null}
                  </div>
                  {!theme.allowed && theme.state === "buy" && !theme.buyable ? (
                    <p className="pc-sd-hint is-error">This theme cannot be bought in {shop.currency} yet.</p>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <StallConfirm
        open={wanted !== null}
        title={`Use ${wanted?.name ?? "this theme"}?`}
        body="Your items, bio and links stay. Colours, pictures and text you changed in the current theme go back to the new theme's own."
        confirmLabel="Use this theme"
        onClose={() => setWanted(null)}
        onConfirm={() => {
          if (wanted) void activate(wanted);
        }}
      />
    </>
  );
}
