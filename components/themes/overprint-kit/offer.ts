"use client";

import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";

export const OPEN_OFFER = "op-open-offer";
export const openOffer = () => window.dispatchEvent(new Event(OPEN_OFFER));

/** The popup offer. A live store shows it only once the owner has typed a discount code. */
export function useOffer() {
  const section = useKitSection("overprint_promo_popup");
  const { isPreview } = useStorefront();
  const code = str(section.code).trim();
  const enabled = Boolean(section.type) && section.enabled !== false && Boolean(isPreview || code);
  return { section, code, enabled, isPreview };
}
