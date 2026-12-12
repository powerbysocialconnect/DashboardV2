"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { searchWords } from "@/lib/storefront/searchText";

export type StoreSearchStatus = "idle" | "loading" | "ready" | "error";

export interface StoreSearchState {
  status: StoreSearchStatus;
  items: any[];
  total: number;
  /** True while the next page of matches is being loaded. */
  loadingMore: boolean;
  /** True when the "show more" request failed (the first matches stay on screen). */
  moreFailed: boolean;
  loadMore: () => void;
  retry: () => void;
}

const DEBOUNCE_MS = 250;
export const FIRST_PAGE = 6;
export const NEXT_PAGE = 12;

/**
 * Store search for every theme, asked of the server (the whole catalogue of this store).
 * A short typing delay, and an older, slower answer can never replace a newer one: each
 * request is cancelled when the text changes, and its answer is ignored unless it is the latest.
 * `enabled` false (preview, no store, closed panel) keeps it idle.
 */
export function useStoreSearch(subdomain: string, text: string, enabled: boolean, firstPage: number = FIRST_PAGE): StoreSearchState {
  const [status, setStatus] = useState<StoreSearchStatus>("idle");
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const itemsRef = useRef<any[]>([]);
  itemsRef.current = items;

  const words = searchWords(text).join(" ");

  const fetchPage = useCallback(
    async (offset: number, limit: number, signal: AbortSignal) => {
      const url = `/api/storefront/search?subdomain=${encodeURIComponent(subdomain)}&q=${encodeURIComponent(words)}&limit=${limit}&offset=${offset}`;
      const res = await fetch(url, { signal, cache: "no-store" });
      if (!res.ok) throw new Error("search failed");
      const body = await res.json();
      return { products: Array.isArray(body?.products) ? body.products : [], total: Number(body?.total) || 0 };
    },
    [subdomain, words]
  );

  useEffect(() => {
    controller.current?.abort();
    const id = ++latest.current;
    setMoreFailed(false);
    setLoadingMore(false);
    if (!enabled || !subdomain || !words) {
      setStatus("idle");
      setItems([]);
      setTotal(0);
      return;
    }
    setStatus("loading");
    const ctl = new AbortController();
    controller.current = ctl;
    const timer = window.setTimeout(() => {
      fetchPage(0, firstPage, ctl.signal)
        .then((page) => {
          if (latest.current !== id) return;
          setItems(page.products);
          setTotal(page.total);
          setStatus("ready");
        })
        .catch(() => {
          if (latest.current !== id || ctl.signal.aborted) return;
          setItems([]);
          setTotal(0);
          setStatus("error");
        });
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      ctl.abort();
    };
  }, [enabled, subdomain, words, attempt, fetchPage, firstPage]);

  const loadMore = useCallback(() => {
    if (status !== "ready" || loadingMore) return;
    const id = latest.current;
    const ctl = new AbortController();
    controller.current = ctl;
    setLoadingMore(true);
    setMoreFailed(false);
    fetchPage(itemsRef.current.length, NEXT_PAGE, ctl.signal)
      .then((page) => {
        if (latest.current !== id) return;
        setItems((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...page.products.filter((p: any) => !seen.has(p.id))];
        });
        setTotal(page.total);
        setLoadingMore(false);
      })
      .catch(() => {
        if (latest.current !== id || ctl.signal.aborted) return;
        setLoadingMore(false);
        setMoreFailed(true);
      });
  }, [fetchPage, loadingMore, status]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { status, items, total, loadingMore, moreFailed, loadMore, retry };
}
