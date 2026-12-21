"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toSearchItem, searchCategoryLinks, type SearchPanelItem } from "@/lib/storefront/searchItems";
import { deriveSearchView, nextFocusIndex, fillCount } from "@/lib/storefront/searchPanelState";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useStoreLink, useUIStrings } from "./ThemeFrame";
import { useStoreSearch } from "./useStoreSearch";

/** Matches shown at first: two rows of four. */
const PANEL_FIRST_PAGE = 8;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export type { SearchPanelItem };

/** The same fields the server search reads: name, brand, category, tags and description. */
function productMatches(p: any, needle: string, categories: any[] | undefined): boolean {
  const categoryNames = [p?.category, ...(categories || []).filter((c: any) => String(c?.id) === String(p?.category_id)).map((c: any) => c?.name)];
  const tags = Array.isArray(p?.tags) ? p.tags : [];
  return [p?.name, p?.brand, p?.description, ...categoryNames, ...tags].some((v) => String(v || "").toLowerCase().includes(needle));
}

/**
 * Behaviour shared by theme-owned search panels: what to search, the states, and the dialog
 * rules (Esc, focus in, focus kept inside, focus back on the search button, page scroll locked).
 * A theme panel only decides how it looks. How products are found is unchanged (useStoreSearch).
 */
export function useSearchPanel() {
  const { products, categories, currency, subdomain, isPreview } = useStorefront();
  const t = useUIStrings();
  const getStoreLink = useStoreLink();
  const { isSearchOpen: open, closeSearch: close } = useUI();
  const [query, setQuery] = useState("");
  const [entered, setEntered] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  // A real store: the server searches every product. The editor preview and demo stores have no
  // store behind them, so they filter the sample products they were given.
  const live = Boolean(subdomain) && !isPreview;
  const search = useStoreSearch(String(subdomain || ""), query, live && open, PANEL_FIRST_PAGE);

  const needle = query.trim().toLowerCase();
  const localHits = useMemo(
    () => (needle.length > 1 ? (products || []).filter((p: any) => productMatches(p, needle, categories)).slice(0, PANEL_FIRST_PAGE) : []),
    [products, categories, needle]
  );
  const source: any[] = live ? search.items : localHits;
  const total = live ? search.total : localHits.length;

  const view = deriveSearchView({ live, query, status: search.status, shown: source.length, total });

  const items: SearchPanelItem[] = useMemo(() => source.map((p: any) => toSearchItem(p, getStoreLink)), [source, getStoreLink]);
  // The store's own categories that have products, for the opening view. Already loaded: no request.
  const categoryLinks = useMemo(() => searchCategoryLinks(categories, products, getStoreLink), [categories, products, getStoreLink]);

  // opening: remember the search button, lock the page, move focus into the box
  useEffect(() => {
    if (!open) {
      setEntered(false);
      return;
    }
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => {
      setEntered(true);
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    });
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      const back = opener.current;
      opener.current = null;
      if (back && document.contains(back)) back.focus({ preventScroll: true });
    };
  }, [open]);

  // Esc and the Tab trap listen on the document while the panel is open, so they still work when
  // focus has fallen to the page (a click on blank space, or a button that was just disabled).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((n) => n.offsetParent !== null);
      const active = document.activeElement;
      const current = nodes.indexOf(active as HTMLElement);
      const next = nextFocusIndex(nodes.length, current, e.shiftKey);
      if (next < 0) return;
      // Tab moves on its own inside the panel; only the ends (or focus outside the panel) wrap.
      const outside = current < 0;
      if (outside || (e.shiftKey && active === nodes[0]) || (!e.shiftKey && active === nodes[nodes.length - 1])) {
        e.preventDefault();
        nodes[next]?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  const countText = view.showCount ? fillCount(total === 1 ? t.searchResultsCountOne : t.searchResultsCount, total) : "";

  return {
    open,
    close,
    entered,
    query,
    setQuery,
    trimmed: query.trim(),
    view,
    items,
    /** The matched products themselves, for a panel that draws full product cards. */
    found: source,
    categoryLinks,
    total,
    countText,
    currency,
    t,
    shopAllHref: getStoreLink("/collections/all"),
    loadingMore: live && search.loadingMore,
    moreFailed: live && search.moreFailed,
    loadMore: search.loadMore,
    retry: search.retry,
    panelRef,
    inputRef,
  };
}
