"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall } from "@/components/stalls/useActiveStall";
import { getStallPlanLimits, isGiftedStall, parseStallPlanParam, STALL_PLAN_LIMITS, type StallPlanTier } from "@/lib/stalls/plans";

const PLAN_POINTS: Record<StallPlanTier, string[]> = {
  basic: ["10 items, 4 photos each", "4 ready-made palettes per theme", "Hide sections you do not need"],
  plus: [
    "40 items, 8 photos each",
    "Every colour, font, background and layout setting",
    "Sale prices, size and colour options",
    "Pin up to 3 items",
  ],
  pro: [
    "75 items, 12 photos each",
    "Everything in Plus",
    "Digital downloads",
    "Pin up to 10 items",
    "Remove \u201cMade with PixeoCommerce\u201d",
  ],
};

function Plans() {
  const stall = useActiveStall();
  const wanted = parseStallPlanParam(useSearchParams()?.get("plan"));
  const current = getStallPlanLimits(stall.planName);
  const gifted = isGiftedStall({ plan_source: stall.planSource });
  const giftedEndLabel =
    gifted && stall.giftedUntil
      ? new Date(stall.giftedUntil).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : null;

  return (
    <>
      <StallPageHead
        title="Plans"
        badge={`${stall.name} · ${current.shortLabel}`}
        back={{ href: "/dashboard/stall", label: "Overview" }}
      />
      {gifted ? (
        <div className="pc-sd-lock-note is-top" role="status">
          <strong>Free plan from PixeoCommerce</strong>
          {giftedEndLabel
            ? ` · Active until ${giftedEndLabel}. When it ends, extra items over 10 are hidden (not deleted).`
            : " · No end date."}
        </div>
      ) : (
        <div className="pc-sd-lock-note is-top" role="status">
          Paid stall plans cannot be bought yet. They open here together with stall checkout, and you will not be
          charged before then.
        </div>
      )}
      <div className="pc-sd-plans">
        {(["basic", "plus", "pro"] as const).map((tier) => {
          const plan = STALL_PLAN_LIMITS[tier];
          const isCurrent = tier === current.tier;
          return (
            <section key={tier} className={`pc-sd-card pc-sd-plan${wanted === tier ? " is-wanted" : ""}`}>
              <div className="pc-sd-feature-head">
                <h2>{plan.shortLabel}</h2>
                {isCurrent ? <span className="pc-sd-badge is-ok">Your plan</span> : null}
              </div>
              <p className="pc-sd-plan-price">
                {isCurrent && gifted ? (
                  "Free plan from PixeoCommerce"
                ) : (
                  <>
                    {plan.priceMonthly === 0 ? "Free" : `£${plan.priceMonthly.toFixed(2)}`}
                    {plan.priceMonthly > 0 ? <small> a month</small> : null}
                  </>
                )}
              </p>
              <ul className="pc-sd-list">
                {PLAN_POINTS[tier].map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

export default function StallPlanPage() {
  return (
    <Suspense fallback={null}>
      <Plans />
    </Suspense>
  );
}
