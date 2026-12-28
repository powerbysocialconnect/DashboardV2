"use client";

import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";

export const OPEN_OFFER = "op-open-offer";
export const openOffer = () => window.dispatchEvent(new Event(OPEN_OFFER));

/** The theme editor always shows the offer. A live store and the theme demo show it only with a discount code. */
export function offerShown(section: Record<string, unknown>, isPreview: boolean, isShowcase: boolean): boolean {
  if (!section.type || section.enabled === false) return false;
  return Boolean(str(section.code).trim()) || (isPreview && !isShowcase);
}

export function useOffer() {
  const section = useKitSection("overprint_promo_popup");
  const { isPreview, store } = useStorefront();
  const code = str(section.code).trim();
  const enabled = offerShown(section, Boolean(isPreview), store?.isShowcase === true);
  return { section, code, enabled, isPreview };
}
