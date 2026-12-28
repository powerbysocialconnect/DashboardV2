"use client";

import { useEffect, useState } from "react";

/**
 * Whether the store runs a sale right now, asked of the server (the whole catalogue, not just the
 * newest 200). undefined = still asking, null = could not be read (callers fall back to the list
 * they have). The answer is kept for one minute per visit, so a sale that starts or ends shows
 * within a minute at most.
 */
const SALE_ANSWER_MS = 60_000;
export function useHasSale(subdomain: string, skip: boolean): boolean | null | undefined {
  const [answer, setAnswer] = useState<boolean | null | undefined>(undefined);
  useEffect(() => {
    if (skip || !subdomain) return;
    const key = `bk-sale-v1:${subdomain}`;
    try {
      const cached = JSON.parse(sessionStorage.getItem(key) || "null");
      if (cached && Date.now() - cached.at < SALE_ANSWER_MS && typeof cached.value === "boolean") {
        setAnswer(cached.value);
        return;
      }
    } catch {
      /* storage blocked */
    }
    let live = true;
    fetch(`/api/storefront/sale?subdomain=${encodeURIComponent(subdomain)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!live) return;
        const value = typeof body?.hasSale === "boolean" ? body.hasSale : null;
        setAnswer(value);
        if (value !== null) {
          try {
            sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
          } catch {
            /* storage full or blocked */
          }
        }
      })
      .catch(() => live && setAnswer(null));
    return () => {
      live = false;
    };
  }, [subdomain, skip]);
  return answer;
}
