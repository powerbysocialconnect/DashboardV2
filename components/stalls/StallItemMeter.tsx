import { getStallPlanLimits, STALL_ITEM_LIMIT_NUDGE } from "@/lib/stalls/plans";

/** "8 of 10 items" with a bar, and the nudge once the stall is 80% full. */
export function StallItemMeter({ planName, count }: { planName: string | null; count: number }) {
  const limits = getStallPlanLimits(planName);
  const nudge =
    limits.tier === "pro" ? "Running out of room? Open a full Store and keep everything." : STALL_ITEM_LIMIT_NUDGE;
  return (
    <div className="pc-sd-group">
      <strong>
        {count} of {limits.maxItems} items
      </strong>
      <div
        className="pc-sd-meter"
        role="progressbar"
        aria-valuenow={Math.min(count, limits.maxItems)}
        aria-valuemin={0}
        aria-valuemax={limits.maxItems}
        aria-label={`${count} of ${limits.maxItems} items`}
      >
        <div
          className="pc-sd-meter-fill"
          style={{ width: `${Math.min(100, Math.round((count / limits.maxItems) * 100))}%` }}
        />
      </div>
      {count / limits.maxItems >= 0.8 ? <p className="pc-sd-hint">{nudge}</p> : null}
    </div>
  );
}
