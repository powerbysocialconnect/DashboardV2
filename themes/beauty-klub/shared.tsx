"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { formatPrice } from "@/lib/currency";
import { useStoreLink, useStorefront } from "@/components/themes/shared/ThemeFrame";
import { createClient } from "@/lib/supabase/client";
import { resolveSampleLink } from "@/lib/themes/samplePageLinks";
import { liveLinkTarget } from "./homeAnchors";

export { BK_SALE_PATH, isOnSale, liveLinkTarget, pickProducts, renderedAnchors } from "./homeAnchors";

/* ─── page context (which page, every section incl. the announcement bar) ─── */

export interface BkContextValue {
  sections: any[];
  page: "home" | "product" | "other";
  /**
   * Anchor ids the home page really renders (sections that are on and not empty).
   * On a live store a "/#anchor" link to anything else is hidden. Missing = not known, links stay.
   */
  anchors?: ReadonlySet<string> | null;
  /** The store has at least one discounted product; null/missing = not known yet. */
  hasSale?: boolean | null;
}

const BkContext = createContext<BkContextValue>({ sections: [], page: "home" });

export function BkProvider({ value, children }: { value: BkContextValue; children: React.ReactNode }) {
  return <BkContext.Provider value={value}>{children}</BkContext.Provider>;
}

export function useBk(): BkContextValue {
  return useContext(BkContext);
}

/** First section of a type (or id); `{}` when missing so reads never crash. */
export function useBkSection(type: string): Record<string, any> {
  const { sections } = useBk();
  return sections.find((s: any) => s && (s.type === type || s.id === type)) || {};
}

export function isOn(section: Record<string, any>): boolean {
  return Boolean(section) && section.enabled !== false;
}

export function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : value == null ? fallback : String(value);
}

export function list<T = Record<string, any>>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function csv(value: unknown): string[] {
  return str(value)
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Inline CSS custom properties; empty values are skipped so CSS fallbacks apply. */
export function cssVars(vars: Record<string, unknown>): React.CSSProperties {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars)) {
    if (v !== undefined && v !== null && v !== "") out[k] = String(v);
  }
  return out as React.CSSProperties;
}

/* ─── links ─── */

/**
 * Resolves a merchant link: "/#anchor" (or "#anchor") jumps to a home-page section,
 * "/path" stays inside the store. Defaults use "/#anchor" so they pass the merchant
 * link check (links must start with / or http).
 */
export function useBkHref(): (value: unknown) => string {
  const getStoreLink = useStoreLink();
  return useCallback(
    (value: unknown) => {
      let v = str(value).trim();
      if (v.startsWith("/#")) v = v.slice(1);
      if (!v) return getStoreLink("/");
      // Always store-rooted: on the home page this is still an in-page jump (same path + hash).
      if (v.startsWith("#")) return `${getStoreLink("/").replace(/\/$/, "") || "/"}${v}`;
      if (/^(https?:|mailto:|tel:)/i.test(v)) return v;
      if (v.startsWith("/")) return getStoreLink(v);
      return v;
    },
    [getStoreLink]
  );
}

/** The pages a new Beauty Klub store starts with; the public demo links to these and no others. */
const STARTER_PAGES = ["delivery", "return-policy", "gift-card", "loyalty-program", "about-us", "reviews", "contacts", "stores"];

/**
 * Every merchant link (menus, footer, buttons, cards). A sample "/#footer" link opens the
 * store's own page of the same name when it exists. On a live store a link that would
 * lead nowhere returns null and the caller hides it (see liveLinkTarget). The public demo
 * follows the same rule with the pages a new store starts with, so it shows only what a new
 * store shows; the editor preview keeps every sample link.
 */
export function useBkLink(): (link: { label?: unknown; url?: unknown }) => string | null {
  const href = useBkHref();
  const { store, headerPages, footerPages, isPreview, settings } = useStorefront();
  const { anchors, hasSale } = useBk();
  const showcase = store?.isShowcase === true;
  const published = showcase ? STARTER_PAGES : (settings?.publishedPageSlugs as string[] | undefined);
  const keepSamples = Boolean(isPreview) && !showcase;
  return useCallback(
    (link) => {
      // Published pages count too, so a footer link finds its page without the owner adding it to a menu.
      const pages = [
        ...(footerPages ?? []),
        ...(headerPages ?? []),
        ...(published ?? []).map((slug) => ({ title: slug.replace(/-/g, " "), slug })),
      ];
      if (keepSamples) return href(resolveSampleLink({ label: str(link.label), url: str(link.url) }, pages));
      const target = liveLinkTarget(link, { anchors: anchors ?? null, pages, hasSale: hasSale ?? null });
      return target === null ? null : href(target);
    },
    [href, headerPages, footerPages, published, keepSamples, anchors, hasSale]
  );
}

/**
 * The store's live products (price facts only) for the link rules on pages that pass no
 * product list (collection, cart, policy pages). Home and product pages already pass it;
 * it is kept for the visit so other pages do not ask again.
 */
const CATALOG_SELECT =
  "id, price, compare_at_price, sale_price, sale_starts_at, sale_ends_at, category_id, product_categories(category_id), product_variants(price, compare_at_price, sale_price, active)";

/**
 * Whether the store runs a sale right now, asked of the server (the whole catalogue, not just the
 * newest 200). undefined = still asking, null = could not be read (callers fall back to the list
 * they have). The answer is kept for one minute per visit, so a sale that starts or ends shows
 * within a minute at most.
 */
const SALE_ANSWER_MS = 60_000;
export function useBkHasSale(subdomain: string, skip: boolean): boolean | null | undefined {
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

export function useBkCatalog(storeId: string, known: any[] | null, skip: boolean): any[] | null {
  const [fetched, setFetched] = useState<any[] | null>(null);
  useEffect(() => {
    if (skip || !storeId) return;
    const key = `bk-catalog-v3:${storeId}`;
    if (known) {
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify(known.map((p) => ({ id: p.id, price: p.price, compare_at_price: p.compare_at_price, sale_price: p.sale_price, sale_starts_at: p.sale_starts_at, sale_ends_at: p.sale_ends_at, category_id: p.category_id, product_categories: p.product_categories, product_variants: (p.product_variants || []).map((v: any) => ({ price: v.price, compare_at_price: v.compare_at_price, sale_price: v.sale_price, active: v.active })) })))
        );
      } catch {
        /* storage full or blocked */
      }
      return;
    }
    try {
      const cached = sessionStorage.getItem(key);
      if (cached) {
        setFetched(JSON.parse(cached));
        return;
      }
    } catch {
      /* storage blocked */
    }
    let live = true;
    createClient()
      .from("products")
      .select(CATALOG_SELECT)
      .eq("store_id", storeId)
      .eq("active", true)
      .eq("visibility", "visible")
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data, error }) => {
        if (!live || error || !data) return;
        setFetched(data);
        try {
          sessionStorage.setItem(key, JSON.stringify(data));
        } catch {
          /* storage full or blocked */
        }
      });
    return () => {
      live = false;
    };
  }, [storeId, known, skip]);
  return known ?? fetched;
}

/* ─── money ─── */

export function bkMoney(amount: number, currency: string, hideZeroDecimals: boolean): string {
  const formatted = formatPrice(Number(amount) || 0, currency);
  return hideZeroDecimals ? formatted.replace(/[.,]00(?=\D*$)/, "") : formatted;
}

/* ─── brand marks ─── */

export function Wordmark({ text, className, style }: { text: string; className?: string; style?: React.CSSProperties }) {
  const i = text.indexOf(" ");
  return (
    <span
      className={`bk-wordmark${className ? ` ${className}` : ""}`}
      // Shrinks names longer than the 11-character demo wordmark so they still fit the row.
      style={{ ["--bk-wm-fit" as string]: String(Math.min(1, 11 / Math.max(1, text.length))), ...style }}
    >
      {i < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, i)}
          <span>{text.slice(i)}</span>
        </>
      )}
    </span>
  );
}

/**
 * Brand text with the store's own name as the fallback, so an empty wordmark or
 * monogram setting shows the merchant's brand, never the demo one.
 */
export function useBrand(): { name: string; wordmark: (v: unknown) => string; initials: (a: unknown, b: unknown) => [string, string] } {
  const { store } = useStorefront();
  const name = str(store?.name).trim();
  const words = name.split(/\s+/).filter(Boolean);
  const auto: [string, string] = [
    (words[0]?.[0] ?? "").toLowerCase(),
    (words[1]?.[0] ?? words[0]?.[1] ?? "").toLowerCase(),
  ];
  return {
    name,
    wordmark: (v) => str(v) || name,
    initials: (a, b) => (str(a) || str(b) ? [str(a), str(b)] : auto),
  };
}

export function Monogram({ first, second, label }: { first: string; second: string; label?: string }) {
  return (
    <span className="bk-monogram" aria-label={label || undefined} role={label ? "img" : undefined}>
      {first}
      <span>{second}</span>
    </span>
  );
}

/* ─── icons (24×24 line icons, stroke 1.6) ─── */

const PATHS: Record<string, React.ReactNode> = {
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4 4" />
    </>
  ),
  bag: (
    <>
      <path d="M5 8h14l1 13H4L5 8Z" />
      <path d="M9 10V6a3 3 0 0 1 6 0v4" />
    </>
  ),
  account: (
    <>
      <circle cx="12" cy="7.5" r="3.5" />
      <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  right: <path d="m9 5 7 7-7 7" />,
  left: <path d="m15 5-7 7 7 7" />,
  up: <path d="m5 15 7-7 7 7" />,
  down: <path d="m5 9 7 7 7-7" />,
  share: <path d="M8 9H5v12h14V9h-3M12 15V3m-4 4 4-4 4 4" />,
  heart: (
    <path d="M20.4 5.4a4.8 4.8 0 0 0-6.8 0L12 7l-1.6-1.6a4.8 4.8 0 1 0-6.8 6.8l1.6 1.6 6.8 6.8 6.8-6.8 1.6-1.6a4.8 4.8 0 0 0 0-6.8Z" />
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  plus: <path d="M5 12h14M12 5v14" />,
  minus: <path d="M5 12h14" />,
};

export type BkIconName = keyof typeof PATHS;

export function Icon({ name }: { name: BkIconName }) {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}

/* ─── product helpers ─── */

export function categoryName(product: any, categories: any[]): string {
  if (!product) return "";
  const direct = product.categories?.name;
  if (typeof direct === "string" && direct) return direct;
  const viaJoin = Array.isArray(product.product_categories)
    ? product.product_categories.map((pc: any) => pc?.categories?.name).find(Boolean)
    : "";
  if (viaJoin) return viaJoin;
  const id = product.category_id || product.product_categories?.[0]?.category_id;
  const found = Array.isArray(categories) ? categories.find((c: any) => c.id === id) : null;
  return found?.name || "";
}
