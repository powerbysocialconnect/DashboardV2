"use client";

import React, { createContext, useCallback, useContext } from "react";
import { formatPrice } from "@/lib/currency";
import { useStoreLink, useStorefront } from "@/components/themes/shared/ThemeFrame";
import { resolveSampleLink } from "@/lib/themes/samplePageLinks";

/* ─── page context (which page, every section incl. the announcement bar) ─── */

export interface BkContextValue {
  sections: any[];
  page: "home" | "product" | "other";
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

/**
 * Menu links (category menu, footer): a sample "/#footer" link opens the store's own
 * page of the same name when it exists, and "/#brands" opens the catalog while the
 * brand strip is off, so no default link jumps to nothing.
 */
export function useBkMenuHref(): (link: { label?: unknown; url?: unknown }) => string {
  const href = useBkHref();
  const { headerPages, footerPages } = useStorefront();
  const strip = useBkSection("bk_brand_strip");
  const brandsOn = strip.type === "bk_brand_strip" && strip.enabled !== false && list(strip.items).length > 0;
  return useCallback(
    (link) => {
      const pages = [...(footerPages ?? []), ...(headerPages ?? [])];
      let url = resolveSampleLink({ label: str(link.label), url: str(link.url) }, pages);
      if (!brandsOn && url.trim() === "/#brands") url = "/collections/all";
      return href(url);
    },
    [href, headerPages, footerPages, brandsOn]
  );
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

/** Products for a shelf: latest (with offset), a collection, or hand-picked. */
export function pickProducts(
  products: any[],
  opts: { source?: unknown; categoryId?: unknown; productIds?: unknown; offset?: unknown; limit?: unknown }
): any[] {
  const all = Array.isArray(products) ? products : [];
  const limit = Math.max(1, Number(opts.limit) || 4);
  const source = str(opts.source, "latest");
  const ids = list<string>(opts.productIds).filter((id) => typeof id === "string");
  if (source === "manual" && ids.length > 0) {
    const byId = new Map(all.map((p) => [p.id, p]));
    return ids.map((id) => byId.get(id)).filter(Boolean).slice(0, limit);
  }
  const categoryId = str(opts.categoryId);
  if (source === "category" && categoryId) {
    return all
      .filter(
        (p) =>
          p.category_id === categoryId ||
          (Array.isArray(p.product_categories) &&
            p.product_categories.some((pc: any) => pc?.category_id === categoryId))
      )
      .slice(0, limit);
  }
  const offset = Math.max(0, Number(opts.offset) || 0);
  const slice = all.slice(offset, offset + limit);
  // Small catalogues: fall back to the first products rather than an empty shelf.
  return slice.length > 0 ? slice : all.slice(0, limit);
}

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
