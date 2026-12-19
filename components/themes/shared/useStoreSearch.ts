"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { searchWords } from "@/lib/storefront/searchText";
import { createSearchSession, IDLE_SEARCH, type SearchState } from "@/lib/storefront/searchSession";

export type StoreSearchStatus = SearchState["status"];

export interface StoreSearchState extends SearchState {
  loadMore: () => void;
  retry: () => void;
}

const DEBOUNCE_MS = 250;
export const FIRST_PAGE = 6;
export const NEXT_PAGE = 12;

/**
 * Store search for every theme, asked of the server (the whole catalogue of this store).
 * `enabled` false (preview, no store, closed panel) keeps it idle. The timing rules (typing delay,
 * newest answer wins) live in lib/storefront/searchSession.ts.
 */
export function useStoreSearch(subdomain: string, text: string, enabled: boolean, firstPage: number = FIRST_PAGE): StoreSearchState {
  const [state, setState] = useState<SearchState>(IDLE_SEARCH);
  const session = useRef<ReturnType<typeof createSearchSession> | null>(null);

  useEffect(() => {
    const s = createSearchSession({
      firstPage,
      nextPage: NEXT_PAGE,
      debounceMs: DEBOUNCE_MS,
      onChange: setState,
      fetchPage: async (words, offset, limit, signal) => {
        const url = `/api/storefront/search?subdomain=${encodeURIComponent(subdomain)}&q=${encodeURIComponent(words)}&limit=${limit}&offset=${offset}`;
        const res = await fetch(url, { signal, cache: "no-store" });
        if (!res.ok) throw new Error("search failed");
        const body = await res.json();
        return { products: Array.isArray(body?.products) ? body.products : [], total: Number(body?.total) || 0 };
      },
    });
    session.current = s;
    return () => {
      s.dispose();
      if (session.current === s) session.current = null;
    };
  }, [subdomain, firstPage]);

  const words = searchWords(text).join(" ");
  useEffect(() => {
    session.current?.setQuery(words, enabled && Boolean(subdomain));
  }, [words, enabled, subdomain, firstPage]);

  const loadMore = useCallback(() => session.current?.loadMore(), []);
  const retry = useCallback(() => session.current?.retry(), []);
  return { ...state, loadMore, retry };
}
