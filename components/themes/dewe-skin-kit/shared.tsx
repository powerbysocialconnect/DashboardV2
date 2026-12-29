"use client";

/** Small helpers the DEWÉ SKIN components share: links, brand name, toast, add to bag. */
import React, { createContext, useEffect, useState } from "react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { getCardPrice, resolvePrice, isSoldOut } from "@/lib/commerce/productUtils";
import { cartLineId } from "@/lib/commerce/cartLine";
import { bagImage, optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import { kitHref, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";

/** True on the home page when the footer is drawn inside the routine block. */
export const EmbeddedFooterContext = createContext(false);

/** kitHref that is also empty, on a live shop, for a page the owner has not published (it would be a 404). */
export function usePageHref(): (url: unknown) => string {
  const { isPreview, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  return (url) => (!isPreview && isUnpublishedPageLink(url, settings?.publishedPageSlugs) ? "" : kitHref(url, getStoreLink));
}

/** The home page anchors this design links to by itself. */
const OWN_ANCHORS = ["bestsellers", "story", "collection", "routine"];
const ANCHOR_FIELDS: Record<string, string[]> = {
  dewe_bestsellers: ["anchorId"],
  dewe_philosophy: ["card1Anchor", "card2Anchor"],
  dewe_routine: ["anchorId"],
};

/** False for a link to one of those anchors while no block answers to it (switched off or renamed). */
export function useLiveLink(): (url: unknown) => boolean {
  const { sections } = useStorefront();
  return (url) => {
    const target = /^\/?#([\w-]+)$/.exec(str(url).trim())?.[1];
    if (!target || !OWN_ANCHORS.includes(target)) return true;
    return sections.some((s: any) => s?.enabled !== false && (ANCHOR_FIELDS[s?.type] ?? []).some((key) => str(s[key]).trim() === target));
  };
}

/** The store name: the owner's typed one, else the store's own. */
export function useStoreName(): string {
  const h = useKitSection("header");
  const { store } = useStorefront();
  const sample = useKitDefault("header", "logoText");
  const typed = str(h.logoText).trim();
  return (typed && typed !== sample ? typed : str(store?.name)) || typed;
}

/** Puts the store name, without a trailing "Skin" or "Beauty", where a text says {brand}. */
export function useBrandText(): (value: unknown) => string {
  const brand = useStoreName().replace(/\s+(skin|skincare|beauty)$/i, "");
  return (value) => str(value).split("{brand}").join(brand).replace(/ {2,}/g, " ").trim();
}

/** One short message at the bottom of the screen. */
const EVENT = "dewe-toast";
export function say(message: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

export function Toast() {
  const [message, setMessage] = useState("");
  const [on, setOn] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = (event: Event) => {
      setMessage((event as CustomEvent<string>).detail);
      setOn(true);
      clearTimeout(timer);
      timer = setTimeout(() => setOn(false), 3200);
    };
    window.addEventListener(EVENT, show);
    return () => {
      window.removeEventListener(EVENT, show);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div className={`toast${on ? " on" : ""}`} role="status" aria-live="polite">
      {message}
    </div>
  );
}

/** The bag line for a product and, where it has options, the picked variant. */
export function bagLine(product: any, variant: any | null, quantity = 1) {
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

/** Adds a line, then shows the bag panel; a store that uses the bag page gets a short message instead. */
export function useAddToBag() {
  const { cartDrawerConfig } = useStorefront();
  const words = useKitSection("cart_words");
  const { addItem } = useCart();
  const { openCart } = useUI();
  return (line: Parameters<typeof addItem>[0]) => {
    addItem(line);
    if (cartDrawerConfig?.cartType === "page") say(str(words.addedText).split("{product}").join(line.name));
    else openCart();
  };
}

/** A product with choices to make is picked on its own page. */
export const needsChoice = (product: any): boolean =>
  (product?.product_variants?.length ?? 0) > 1 || (product?.product_modifiers?.length ?? 0) > 0;

export const soldOut = (product: any): boolean => {
  const variants = product?.product_variants ?? [];
  return variants.length === 1 ? isSoldOut(product, variants[0]) : variants.length === 0 && isSoldOut(product, null);
};
