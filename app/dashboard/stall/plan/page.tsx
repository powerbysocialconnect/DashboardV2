"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { StallLoadState, StallMessage, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { StallConfirm } from "@/components/stalls/StallSheet";
import { StallItemMeter } from "@/components/stalls/StallItemMeter";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { currencySymbol } from "@/lib/stalls/currencies";
import { resolveDemoTheme } from "@/lib/stalls/demoStall";
import { getStallPlanLimits, isGiftedStall, parseStallPlanParam, STALL_PLAN_LIMITS, type StallPlanTier } from "@/lib/stalls/plans";
import { parseStallThemeParam } from "@/lib/stalls/stallEntry";

const PLAN_POINTS: Record<StallPlanTier, string[]> = {
  basic: ["10 items, 4 photos each", "4 ready-made palettes per theme", "Hide sections you do not need"],
  plus: [
    "40 items, 8 photos each",
    "Every colour, font, background and layout setting",
    "Sale prices, size and colour options",
    "Free postage over an amount you choose, or on single items",
    "Pin up to 3 items",
    "Remove \u201cMade with PixeoCommerce\u201d",
  ],
  pro: [
    "75 items, 12 photos each",
    "Everything in Plus",
    "Digital downloads",
    "Pin up to 10 items",
  ],
};

interface Billing {
  tier: StallPlanTier;
  currency: string;
  gifted: boolean;
  subscription: { tier: "plus" | "pro"; status: string; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null } | null;
  plans: Record<"plus" | "pro", { priceLabel: string; available: boolean }>;
}

type Upgrade = (
  | { eligible: true; planName: string }
  | { eligible: false; message: string; url: string }
) & { keepsItemLimit: boolean };

/** Said before any payment: what the £10 Entry Online Store plan allows for this stall. */
const entryLimitNote = (keeps: boolean) =>
  keeps
    ? "Your stall is on Pro, so it keeps its 75-item limit on the Entry Online Store plan."
    : "The Entry Online Store plan allows 50 products.";

function Plans() {
  const stall = useActiveStall();
  const { data: itemData } = useStallData<{ itemCount: number }>(stall.id, "stall-items", { cache: true });
  const search = useSearchParams();
  const wanted = parseStallPlanParam(search?.get("plan"));
  const subscribed = parseStallPlanParam(search?.get("subscribed"));
  const cancelled = Boolean(search?.get("cancelled"));
  const rawTheme = parseStallThemeParam(search?.get("theme"));
  const pendingTheme = rawTheme ? resolveDemoTheme(rawTheme) : null;
  const current = getStallPlanLimits(stall.planName);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [upgrade, setUpgrade] = useState<Upgrade | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [appliedTheme, setAppliedTheme] = useState<string | null>(null);
  const [confirmUpgrade, setConfirmUpgrade] = useState(false);
  const [pollExhausted, setPollExhausted] = useState(false);
  const [pollRound, setPollRound] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    cancelled ? { ok: false, text: "Checkout was cancelled. You were not charged." } : null
  );

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const load = useCallback(async () => {
    try {
      const [b, u] = await Promise.all([
        fetch(`/api/dashboard/stores/${stall.id}/stall-billing`, { cache: "no-store" }),
        fetch(`/api/dashboard/stores/${stall.id}/stall-upgrade`, { cache: "no-store" }),
      ]);
      const bj = await b.json().catch(() => ({}));
      if (!b.ok) throw new Error(bj.error || "We could not load your plan.");
      setBilling(bj as Billing);
      if (u.ok) setUpgrade((await u.json()) as Upgrade);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "We could not load your plan.");
    }
  }, [stall.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function post(path: string, body: unknown, key: string) {
    setBusy(key);
    setMessage(null);
    try {
      const res = await fetch(`/api/dashboard/stores/${stall.id}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.url) {
        window.location.assign(json.url);
        return;
      }
      if (res.ok && (json.changed || json.upgraded)) {
        setMessage({ ok: true, text: json.upgraded ? "Your stall is now a Store." : "Your plan has changed." });
        await load();
      } else if (json.needsPlan && json.url) {
        window.location.assign(json.url);
        return;
      } else {
        setMessage({ ok: false, text: json.error || json.message || "That did not work. You were not charged." });
      }
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. You were not charged." });
    }
    setBusy(null);
  }

  const tier = billing?.tier ?? current.tier;
  const gifted = billing ? billing.gifted === true : isGiftedStall({ plan_source: stall.planSource });
  const giftedEndLabel =
    gifted && stall.giftedUntil
      ? new Date(stall.giftedUntil).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : null;
  const sub = billing?.subscription ?? null;
  const rank = { basic: 0, plus: 1, pro: 2 } as const;
  const endDate = sub?.currentPeriodEnd
    ? new Date(sub.currentPeriodEnd).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : null;
  const subscribedReady = Boolean(
    subscribed && (subscribed === "plus" || subscribed === "pro") && billing && rank[tier] >= rank[subscribed]
  );

  // Poll gently while waiting for Stripe webhook to switch the plan on.
  useEffect(() => {
    if (!subscribed || subscribed === "basic" || subscribedReady) return;
    setPollExhausted(false);
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      if (tries > 10) {
        window.clearInterval(timer);
        setPollExhausted(true);
        return;
      }
      void load();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [subscribed, subscribedReady, load, pollRound]);

  function checkAgain() {
    setPollExhausted(false);
    setPollRound((round) => round + 1);
    void load();
  }

  const baseOrder: readonly StallPlanTier[] = ["basic", "plus", "pro"];
  const orderedPlans: readonly StallPlanTier[] =
    isMobile && wanted && wanted !== "basic" && rank[tier] < rank[wanted]
      ? [wanted, ...baseOrder.filter((planTier) => planTier !== wanted)]
      : baseOrder;

  async function applyPendingTheme() {
    if (!pendingTheme) return;
    setBusy("apply-theme");
    setMessage(null);
    try {
      const res = await fetch("/api/dashboard/store/theme", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeCode: pendingTheme.code, storeId: stall.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setAppliedTheme(pendingTheme.code);
        setMessage({ ok: true, text: `${pendingTheme.name} is on your stall.` });
      } else {
        setMessage({ ok: false, text: json.error || "We could not apply that theme yet." });
      }
    } catch {
      setMessage({ ok: false, text: "We could not reach the server. Your theme did not change." });
    }
    setBusy(null);
  }

  return (
    <div className="pc-owner-page is-plan">
      <StallPageHead title="Plans" />
      <StallMessage message={message} />
      {subscribed && (subscribed === "plus" || subscribed === "pro") && !subscribedReady ? (
        <div className="pc-sd-lock-note is-top" role="status">
          {pollExhausted ? (
            <>
              <span>
                Payment received. {STALL_PLAN_LIMITS[subscribed].shortLabel} is still switching on, which can take a
                minute.{" "}
              </span>
              <button
                type="button"
                className="pc-sd-btn"
                disabled={busy !== null}
                onClick={checkAgain}
              >
                Check again
              </button>
            </>
          ) : (
            <span>Thank you. Your new plan switches on in a moment.</span>
          )}
        </div>
      ) : null}
      {!subscribed && !cancelled && wanted && wanted !== "basic" && rank[tier] < rank[wanted] ? (
        <div className="pc-sd-lock-note is-top" role="status">
          {pendingTheme
            ? `Your stall is ready. Choose ${STALL_PLAN_LIMITS[wanted].shortLabel} to unlock ${pendingTheme.name}. `
            : `Your stall is ready. Choose ${STALL_PLAN_LIMITS[wanted].shortLabel} to unlock your plan features. `}
          <Link href="/dashboard/stall/items/new" className="underline underline-offset-2">
            Stay on Basic for now
          </Link>
        </div>
      ) : null}
      {subscribedReady && subscribed && (subscribed === "plus" || subscribed === "pro") && (!pendingTheme || appliedTheme !== pendingTheme.code) ? (
        <div className="pc-sd-lock-note is-top" role="status">
          <span>Thank you. {STALL_PLAN_LIMITS[subscribed].shortLabel} is active.</span>
          {pendingTheme && appliedTheme !== pendingTheme.code ? (
            <>
              {" "}
              <button
                type="button"
                className="pc-sd-btn is-primary"
                disabled={busy !== null}
                onClick={() => void applyPendingTheme()}
              >
                {busy === "apply-theme" ? "Applying..." : `Use ${pendingTheme.name}`}
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      {gifted ? (
        <div className="pc-sd-lock-note is-top" role="status">
          <strong>Free plan from PixeoCommerce</strong>
          {giftedEndLabel
            ? ` · Active until ${giftedEndLabel}. When it ends, extra items over 10 are hidden (not deleted).`
            : " · No end date. There is nothing to pay or manage."}
        </div>
      ) : null}
      {sub?.cancelAtPeriodEnd && endDate ? (
        <div className="pc-sd-lock-note is-top" role="status">
          Your plan ends on {endDate}. After that your stall goes back to Basic and anything over its limits is hidden,
          not deleted.
        </div>
      ) : null}
      {loadError ? <StallLoadState error={loadError} onRetry={() => void load()} /> : null}
      {itemData && billing ? (
        <section className="pc-sd-card pc-owner-usage">
          <h2>Your {STALL_PLAN_LIMITS[tier].shortLabel} plan</h2>
          <StallItemMeter
            variant="head"
            planName={stall.planName}
            count={itemData.itemCount}
            unlimited={stall.unlimitedItems === true}
          />
        </section>
      ) : !loadError ? (
        <section className="pc-sd-card pc-owner-usage pc-sd-usage-skel" role="status" aria-label="Loading plan usage">
          <div className="pc-sd-skel pc-sd-skel-title" aria-hidden="true" />
          <div className="pc-sd-skel pc-sd-skel-bar" aria-hidden="true" />
          <div className="pc-sd-skel pc-sd-skel-sub" aria-hidden="true" />
        </section>
      ) : null}
      <div className="pc-sd-plans">
        {orderedPlans.map((planTier) => {
          const plan = STALL_PLAN_LIMITS[planTier];
          const isCurrent = planTier === tier;
          const paid = planTier === "plus" || planTier === "pro" ? billing?.plans[planTier] : null;
          return (
            <section key={planTier} className={`pc-sd-card pc-sd-plan${wanted === planTier ? " is-wanted" : ""}`}>
              <div className="pc-sd-feature-head">
                <h2>{plan.shortLabel}</h2>
                {isCurrent ? <span className="pc-sd-badge is-ok">Your plan</span> : null}
              </div>
              <p className="pc-sd-plan-price">
                {isCurrent && gifted ? (
                  "Free plan from PixeoCommerce"
                ) : (
                  <>
                    {planTier === "basic" ? "Free" : (paid?.priceLabel ?? `${currencySymbol(stall.currency ?? "GBP")}${plan.priceMonthly.toFixed(2)} /month`).replace(/\/month$/, "")}
                    {planTier !== "basic" ? <small> a month</small> : null}
                  </>
                )}
              </p>
              <ul className="pc-sd-list">
                {PLAN_POINTS[planTier].map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              {planTier !== "basic" && billing && !gifted && !isCurrent ? (
                <div className="pc-sd-plan-actions">
                  {paid?.available ? (
                  <button
                    type="button"
                    className="pc-sd-btn is-primary"
                    disabled={busy !== null}
                    onClick={() =>
                      void post(
                        "stall-billing/checkout",
                        { tier: planTier, ...(pendingTheme ? { theme: pendingTheme.code } : {}) },
                        planTier
                      )
                    }
                  >
                    {busy === planTier
                      ? "One moment..."
                      : sub && sub.status !== "canceled" && rank[planTier] < rank[tier]
                        ? `Switch to ${plan.shortLabel}`
                        : `Get ${plan.shortLabel}`}
                  </button>
                  ) : (
                    <p className="pc-sd-hint">Not available in {billing.currency} yet. You will not be charged.</p>
                  )}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
      {sub && !gifted ? (
        <div className="pc-sd-plan-actions">
          <button type="button" className="pc-sd-btn" disabled={busy !== null} onClick={() => void post("stall-billing/portal", {}, "portal")}>
            {busy === "portal" ? "One moment..." : "Manage billing"}
          </button>
          <p className="pc-sd-hint">Update your card, see invoices or cancel. Cancelling keeps your plan until the month ends.</p>
        </div>
      ) : null}
      {upgrade ? (
        <section className="pc-sd-card pc-sd-upgrade">
          <h2>Ready for a full Store?</h2>
          <p className="pc-sd-hint">
            A Store has its own website, more themes and room to grow. Your items, orders and reviews come with you.
            Themes you bought stay yours.
          </p>
          <p className="pc-sd-hint">{entryLimitNote(upgrade.keepsItemLimit)}</p>
          {upgrade.eligible ? (
            <>
            <p className="pc-sd-hint">You already have a Store plan. Press the button to move this stall.</p>
            <button type="button" className="pc-sd-btn is-primary" disabled={busy !== null} onClick={() => setConfirmUpgrade(true)}>
              Upgrade to a Store
            </button>
            </>
          ) : (
            <>
              <p className="pc-sd-hint">{upgrade.message}</p>
              <a className="pc-sd-btn is-primary" href={upgrade.url} target="_blank" rel="noopener noreferrer">
                See Store plans
              </a>
            </>
          )}
        </section>
      ) : null}
      <StallConfirm
        open={confirmUpgrade}
        title="Turn this stall into a Store?"
        body={`Your items, orders and reviews stay. Your stall plan ends when its paid month does, so you are not charged twice. ${entryLimitNote(upgrade?.keepsItemLimit === true)}`}
        confirmLabel="Upgrade to a Store"
        onClose={() => setConfirmUpgrade(false)}
        onConfirm={() => void post("stall-upgrade", {}, "upgrade")}
      />
    </div>
  );
}

export default function StallPlanPage() {
  return (
    <Suspense fallback={null}>
      <Plans />
    </Suspense>
  );
}
