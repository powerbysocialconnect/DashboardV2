"use client";

/** Small helpers the Crown & Satin components share: links, brand name, add to cart, swipe rows. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { getCardPrice, resolvePrice, isSoldOut } from "@/lib/commerce/productUtils";
import { cartLineId } from "@/lib/commerce/cartLine";
import { bagImage, optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { kitHref, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";
import { Next, Prev } from "./icons";

/** A made-safe link; also empty, on a live shop, for a page the owner has not published (it would be a 404). */
export function usePageHref(): (url: unknown) => string {
  const { isPreview, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  return (url) => (!isPreview && isUnpublishedPageLink(url, settings?.publishedPageSlugs) ? "" : kitHref(url, getStoreLink));
}

/** The store name: the owner's typed one, else the store's own. */
export function useStoreName(): string {
  const h = useKitSection("header");
  const { store } = useStorefront();
  const sample = useKitDefault("header", "logoText");
  const typed = str(h.logoText).trim();
  return (typed && typed !== sample ? typed : str(store?.name)) || typed;
}

/** The drawn wordmark belongs to the design's own name; any other store shows its logo or name. */
export const wordmarkFor = (name: string): string => (name === "Crown & Satin" ? "/themes/crown-and-satin/wordmark.svg" : "");

/** Puts the store name where a text says {brand}. */
export function useBrandText(): (value: unknown) => string {
  const brand = useStoreName();
  return (value) => str(value).split("{brand}").join(brand).replace(/ {2,}/g, " ").trim();
}

/** Fired after a product is added, so the header can show its small box. */
export const ADDED_EVENT = "crown-added";
export type CartLine = Parameters<ReturnType<typeof useCart>["addItem"]>[0];

export function useAddToCart() {
  const { addItem } = useCart();
  return (line: CartLine) => {
    addItem(line);
    window.dispatchEvent(new CustomEvent(ADDED_EVENT, { detail: line }));
  };
}

/** The cart line for a product and, where it has options, the picked variant. */
export function cartLine(product: any, variant: any | null, quantity = 1) {
  const names = variant
    ? optionGroups(product).map((group) => {
        const own = group.values.find((v) => variantsWith(product, { [group.id]: v.id }).some((x: any) => x.id === variant.id));
        return [group.name, own?.value ?? ""];
      })
    : [];
  return {
    id: cartLineId(product.id, variant?.id ?? null),
    product_id: product.id,
    variant_id: variant?.id ?? null,
    variant_name: names.map(([, value]) => value).filter(Boolean).join(" / ") || null,
    variant_selections: Object.fromEntries(names),
    name: product.name,
    price: variant ? resolvePrice(product, variant) : getCardPrice(product).price,
    image: bagImage(product, variant),
    quantity,
  };
}

/** A product with choices to make is picked on its own page. */
export const needsChoice = (product: any): boolean =>
  (product?.product_variants?.length ?? 0) > 1 || (product?.product_modifiers?.length ?? 0) > 0;

export const soldOut = (product: any): boolean => {
  const variants = product?.product_variants ?? [];
  return variants.length === 1 ? isSoldOut(product, variants[0]) : variants.length === 0 && isSoldOut(product, null);
};

/** A grid on a computer; on a phone a swipe row with arrows and a "1/3" counter. */
export function SwipeRow({ className, children }: { className: string; children: React.ReactNode }) {
  const words = useKitSection("product_cards");
  const total = React.Children.toArray(children).length;
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ index: 0, pages: 1 });

  const measure = useCallback(() => {
    const el = row.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (!el || !first) return;
    const step = first.offsetWidth + (parseFloat(getComputedStyle(el).columnGap) || 0);
    if (!step) return;
    const visible = Math.max(1, Math.round(el.clientWidth / step));
    const pages = Math.max(1, total - visible + 1);
    const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
    setAt({ pages, index: atEnd ? pages - 1 : Math.min(pages - 1, Math.round(el.scrollLeft / step)) });
  }, [total]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  const go = (by: number) => {
    const el = row.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (el && first) el.scrollBy({ left: by * (first.offsetWidth + (parseFloat(getComputedStyle(el).columnGap) || 0)), behavior: "smooth" });
  };

  return (
    <>
      <div className={`cs-swipe ${className}`} ref={row} onScroll={measure}>
        {children}
      </div>
      {at.pages > 1 ? (
        <div className="cs-swipe-controls">
          <button type="button" aria-label={str(words.previousLabel)} disabled={at.index === 0} onClick={() => go(-1)}>
            <Prev />
          </button>
          <span>{at.index + 1}/{at.pages}</span>
          <button type="button" aria-label={str(words.nextLabel)} disabled={at.index >= at.pages - 1} onClick={() => go(1)}>
            <Next />
          </button>
        </div>
      ) : null}
    </>
  );
}
