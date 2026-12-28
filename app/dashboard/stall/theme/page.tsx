"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { StallLoadState, StallMessage, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallConfirm } from "@/components/stalls/StallSheet";
import { useActiveStall, useStallData, useStallSay } from "@/components/stalls/useActiveStall";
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

/** The part of each 1600 by 1000 preview the card shows: left edge, top edge and width, so the stall fills the card. */
const PREVIEW_CROP: Record<string, readonly [number, number, number]> = {
  "replay-rack": [169, 76, 1000],
  "half-frame": [232, 82, 1128],
  "still-kiln": [240, 86, 1115],
};
const DEFAULT_CROP = [220, 80, 1160] as const;

function cropStyle(code: string): CSSProperties {
  const [x, y, width] = PREVIEW_CROP[code] ?? DEFAULT_CROP;
  return {
    "--crop-left": `${(-x / width) * 100}%`,
    "--crop-width": `${(1600 / width) * 100}%`,
    "--crop-top": `${(-y / 1000) * 100}%`,
  } as CSSProperties;
}

function LockIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.25" y="7" width="9.5" height="6.5" rx="1.6" />
      <path d="M5.25 7V5a2.75 2.75 0 0 1 5.5 0v2" />
    </svg>
  );
}

function stateNote(theme: ShopTheme, say: (label: string) => string) {
  switch (theme.state) {
    case "owned":
    case "included":
    case "starter":
      return "";
    case "pro_only":
      return say("Included on Stall Pro. Upgrade your stall to unlock.");
    case "buy":
      return theme.freeOn
        ? say(`Buy once for your stall, or get it included on Stall ${theme.freeOn}.`)
        : say("Buy once for your stall, yours to keep.");
    default:
      return "";
  }
}

export default function StallThemePage() {
  const stall = useActiveStall();
  const say = useStallSay();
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
        text: res.ok ? `${theme.name} ${say("is on your stall.")}` : json.error || "We could not change the theme.",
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
    <div className="pc-owner-page is-theme">
      <StallPageHead title="Theme" badge={`${stall.name} · ${limits.shortLabel}`} />
      <StallMessage message={message} />
      {!shop || !branding ? (
        <StallLoadState error={say(shopError || error || "") || null} onRetry={() => void Promise.all([reload(), loadShop()])} />
      ) : (
        <div className="pc-sd-plans">
          {themes.map((theme) => {
            const def = getThemeByCode(theme.code);
            const name = def?.name ?? FALLBACK_NAMES[theme.code] ?? theme.code;
            const current = theme.code === currentCode;
            const locked = !current && !theme.allowed && (theme.state === "buy" || theme.state === "pro_only");
            const working = busy === theme.code;
            return (
              <section
                key={theme.code}
                className={`pc-sd-card pc-sd-theme-card${current ? " is-wanted" : ""}${locked ? " is-locked" : ""}`}
                data-locked={locked ? "true" : undefined}
              >
                <div className="pc-sd-theme-media">
                  {def ? (
                    <img
                      style={cropStyle(theme.code)}
                      src={`/themes/${theme.code}/preview-thumb.webp`}
                      alt={`${name} stall preview`}
                      loading={current ? "eager" : "lazy"}
                      decoding="async"
                      width={640}
                      height={400}
                    />
                  ) : (
                    <div className="pc-sd-theme-soon" aria-hidden="true">
                      {name.slice(0, 1)}
                    </div>
                  )}
                  {locked ? (
                    <span className="pc-sd-theme-lock-pill" aria-label="Locked theme">
                      <LockIcon />
                      <span>Locked</span>
                    </span>
                  ) : null}
                </div>
                <div>
                  <div className="pc-sd-feature-head">
                    <h2>{name}</h2>
                    {current ? (
                      <span className="pc-sd-badge is-ok">In use</span>
                    ) : theme.state === "buy" ? (
                      <span className="pc-sd-badge is-locked">
                        <LockIcon />
                        <span>{theme.priceLabel ? `Locked · ${theme.priceLabel}` : "Locked · Plus"}</span>
                      </span>
                    ) : theme.state === "pro_only" ? (
                      <span className="pc-sd-badge is-locked">
                        <LockIcon />
                        <span>Locked · Pro</span>
                      </span>
                    ) : null}
                  </div>
                  {locked && stateNote(theme, say) ? <p className="pc-sd-hint">{stateNote(theme, say)}</p> : null}
                  <div className="pc-sd-row">
                    {current ? (
                      <Link href="/dashboard/theme/editor" className="pc-sd-btn is-primary">
                        Edit my design
                      </Link>
                    ) : theme.allowed ? (
                      <button
                        type="button"
                        className="pc-sd-btn"
                        disabled={busy !== null}
                        onClick={() => setWanted({ code: theme.code, name })}
                      >
                        Use this theme
                      </button>
                    ) : stall.coOwner ? (
                      <span className="pc-sd-hint">{say("Only the stall owner can unlock this theme.")}</span>
                    ) : theme.state === "pro_only" ? (
                      <Link href="/dashboard/stall/plan?plan=pro" className="pc-sd-btn is-primary">
                        <LockIcon />
                        <span>Upgrade to Pro</span>
                      </Link>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="pc-sd-btn is-primary"
                          disabled={busy !== null || !theme.buyable}
                          onClick={() => void buy(theme.code)}
                        >
                          {working ? "Opening checkout..." : theme.priceLabel ? `Buy theme · ${theme.priceLabel}` : "Buy theme"}
                        </button>
                        {theme.freeOn ? (
                          <Link
                            href={`/dashboard/stall/plan?plan=${theme.freeOn.toLowerCase()}`}
                            className="pc-sd-btn"
                          >
                            Upgrade to {theme.freeOn}
                          </Link>
                        ) : null}
                      </>
                    )}
                    {def ? (
                      <a
                        className="pc-sd-btn pc-owner-preview"
                        href={`/theme-preview/${theme.code}?showcase=1`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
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
        body={`${wanted?.name ?? "This theme"} ${say("will become the theme visitors see on your stall.")} Colours, pictures and text you changed go back to its own. Your items, bio and links stay.`}
        confirmLabel="Use this theme"
        onClose={() => setWanted(null)}
        onConfirm={() => {
          if (wanted) void activate(wanted);
        }}
      />
    </div>
  );
}
