"use client";

import { useEffect, useState } from "react";
import { resolveTokens, type ResolvedTokens } from "@/components/themes/shared/tokens";

/**
 * The store's resolved theme colours, for swatches in the page editor.
 * Returns null while loading or when the theme could not be read; the editor then shows
 * swatches by name only, without a colour chip or a contrast check.
 */
export function useThemeColours(storeId: string): ResolvedTokens | null {
  const [tokens, setTokens] = useState<ResolvedTokens | null>(null);
  useEffect(() => {
    if (!storeId) return;
    let live = true;
    fetch(`/api/dashboard/stores/${storeId}/theme-config`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!live || !data) return;
        // The live store's colours (not an unpublished theme draft): that is what shoppers see.
        setTokens(resolveTokens(data.resolvedConfig?.tokens ?? {}, data.themeDefinition ?? undefined));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [storeId]);
  return tokens;
}
