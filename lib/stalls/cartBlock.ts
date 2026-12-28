/** Why a real stall's bag cannot be paid for. Pure, so the carts and the tests share it. */
import { DEMO_ITEM_PURCHASE_ERROR } from "@/lib/commerce/demoGuard";

/** The sample-item message while the bag holds one of the theme's sample items, else "". */
export function stallSampleItemNote(items: ReadonlyArray<{ isDemo?: boolean }>): string {
  return items.some((i) => i.isDemo === true) ? DEMO_ITEM_PURCHASE_ERROR : "";
}

/**
 * The reason checkout cannot start, or "". A sample item comes first: a seller who has set up
 * payouts still cannot sell it, so the payouts message would send them the wrong way.
 */
export function stallCheckoutBlock(
  items: ReadonlyArray<{ isDemo?: boolean }>,
  stall: { checkoutReady?: boolean; trader?: boolean; traderVerified?: boolean }
): string {
  const sample = stallSampleItemNote(items);
  if (sample) return sample;
  if (stall.checkoutReady) return "";
  return stall.trader && !stall.traderVerified
    ? "This business seller is completing verification before checkout opens."
    : "This seller has not finished setting up payouts yet.";
}
