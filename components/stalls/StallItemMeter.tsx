import { itemLimitsFor, STALL_ITEM_LIMIT_NUDGE, type StallItemRoom } from "@/lib/stalls/plans";

/**
 * "8 of 10 items" with a bar, and the nudge once the stall is 80% full.
 * An admin-unlimited stall reads "8 items, Unlimited": no bar and no upgrade nudge.
 */
export function StallItemMeter({
  planName,
  count,
  unlimited = false,
  loading = false,
  variant = "card",
  room,
}: {
  planName: string | null;
  /** A co-owner of a store that was a stall: count against the Store plan. */
  room?: StallItemRoom;
  count: number;
  unlimited?: boolean;
  /** The count is not known yet, so the unlimited head leaves its line blank instead of saying 0. */
  loading?: boolean;
  /** "head" is the one-line meter beside the Items title ("18 of 25 items on your plan"). */
  variant?: "card" | "head";
}) {
  const limits = itemLimitsFor(planName, room);
  if (variant === "head") {
    if (unlimited) {
      return (
        <div className="pc-owner-meter is-unlimited" data-unlimited-items>
          <strong>No limit on your plan</strong>
          <span>{loading ? "\u00a0" : `${count} ${count === 1 ? "item" : "items"} so far`}</span>
        </div>
      );
    }
    return (
      <div className="pc-owner-meter">
        <span>
          {count} of {limits.maxItems} items on your plan
        </span>
        <div
          className="pc-owner-meter-bar"
          role="progressbar"
          aria-valuenow={Math.min(count, limits.maxItems)}
          aria-valuemin={0}
          aria-valuemax={limits.maxItems}
          aria-label={`${count} of ${limits.maxItems} items`}
        >
          <i style={{ width: `${Math.min(100, Math.round((count / limits.maxItems) * 100))}%` }} />
        </div>
      </div>
    );
  }
  if (unlimited) {
    return (
      <div className="pc-sd-group" data-unlimited-items>
        <strong>
          {count} {count === 1 ? "item" : "items"}
        </strong>
        <p className="pc-sd-hint pc-sd-unlimited">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8" />
          </svg>
          <span>Item limit: Unlimited</span>
        </p>
      </div>
    );
  }
  const nudge = room
    ? "Running out of room? The store owner can move up a Store plan."
    : limits.tier === "pro"
      ? "Running out of room? Open a full Store and keep everything."
      : STALL_ITEM_LIMIT_NUDGE;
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
