"use client";

import { useEffect, useState } from "react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { shopperAccountLink, type ShopperAccountLink } from "@/lib/themes/shopperAccount";

/** The header's account link, or null when the header shows none. */
export function useShopperAccount(
  header: Record<string, unknown>,
  linkKey?: string
): ShopperAccountLink | null {
  const { isSiteMode } = useStorefront();
  const getStoreLink = useStoreLink();
  // The server does not know which host the shopper is on, so the first paint matches it.
  const [currentHost, setCurrentHost] = useState<string | null>(null);
  useEffect(() => setCurrentHost(window.location.host), []);
  return shopperAccountLink(header, { isSiteMode, getStoreLink, currentHost, linkKey });
}
