"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { StallCategoryNode } from "@/lib/stalls/categories";
import type { StallItemData } from "@/lib/stalls/item";
import type { StallLook } from "@/lib/stalls/look";
import type { PublicStallInfo } from "@/lib/stalls/publicStall";
import type { SellerShippingService } from "@/lib/stalls/shipping";
import type { StallCartItem } from "./StallCartDrawer";

/** Everything the stall page, the item page and the cart share. */
export interface StallContextValue {
  storeId: string | null;
  look: StallLook;
  stall: PublicStallInfo | null;
  name: string;
  location: string;
  /** Empty when the stall has no photo: show its first letter instead. */
  avatar: string;
  homeHref: string;
  isPreview: boolean;
  /** Example content is on show: a preview, or a stall without its first item. */
  isSample: boolean;
  /** A live stall with no items yet: it keeps the example photos and layout, but no example prices, names, or links. */
  isLiveEmpty?: boolean;
  /** The public "try a demo stall" pages: Checkout, Message seller, Make an offer and Share only show a note. */
  isDemo: boolean;
  hideBranding: boolean;
  reportLabel: string;
  /** Optional decorative mascot image rendered in the cart drawer header. */
  cartMascot?: string;
  /** Optional desktop masthead navigation (Items dropdown + Share stall link). */
  headerNav?: boolean;
  /** Optional: show plain item prices in cart rows with the one-time 50p per-order fee note. */
  allInCart?: boolean;
  /** Optional: always format prices with two decimal places. */
  exactPrices?: boolean;
  /** Optional: render a desktop CATEGORIES list below the seller card in the left column. */
  sidebarCategories?: boolean;
  /** The editorial layout, see StallThemePresetOptions.lookbook. */
  lookbook?: boolean;
  /** The lookbook's style reference of an untouched sample item, such as "FN-01 / Outerwear", or "". */
  itemRef?: (item: StallItemData) => string;
  /** Lookbook only: the seller's postage services and the buyer's choice, shared by item page and cart. */
  postage?: StallPostageChoice;
  /** Resolved 2-level category tree (main > subcategories) for this stall or its theme sample. */
  categories?: StallCategoryNode[];
  /** One section's own background, or undefined when it follows the theme. */
  sectionStyle: (id: string) => React.CSSProperties | undefined;
  cart: StallCart;
}

export interface StallPostageChoice {
  services: SellerShippingService[];
  freeOverMinor: number | null;
  selectedId: string;
  select: (id: string) => void;
}

export interface StallCart {
  items: StallCartItem[];
  open: boolean;
  setOpen: (open: boolean) => void;
  add: (item: StallCartItem) => void;
  setQuantity: (id: string, quantity: number) => void;
  remove: (id: string) => void;
}

const StallContext = createContext<StallContextValue | null>(null);
export const StallProvider = StallContext.Provider;

export function useStall(): StallContextValue {
  const value = useContext(StallContext);
  if (!value) throw new Error("useStall must be used inside a stall theme");
  return value;
}

function readCart(key: string): StallCartItem[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (i): i is StallCartItem =>
        Boolean(i) && typeof i.id === "string" && typeof i.name === "string" &&
        Number.isFinite(i.pricePounds) && Number.isFinite(i.postagePounds) && Number.isInteger(i.quantity) && i.quantity > 0
    );
  } catch {
    return [];
  }
}

const atMost = (item: StallCartItem, quantity: number) =>
  Math.max(1, Math.min(quantity, item.oneOfOne ? 1 : item.stock ?? 99));

/** What the demo stall says when a button that would really act is pressed. */
export const DEMO_STALL_NOTE = "This is a demo stall. Nothing is sent or charged here.";

/** The buyer's postage choice, kept like the cart so it survives a page change. */
export function useStallPostageChoice(storageKey: string | null) {
  const [selectedId, setSelectedId] = useState("");

  useEffect(() => {
    if (!storageKey) return;
    try {
      setSelectedId(window.localStorage.getItem(storageKey) ?? "");
    } catch {
      // Private browsing: start on the first service.
    }
  }, [storageKey]);

  const select = useCallback(
    (id: string) => {
      setSelectedId(id);
      if (!storageKey) return;
      try {
        window.localStorage.setItem(storageKey, id);
      } catch {
        // Private browsing: the choice still works for this visit.
      }
    },
    [storageKey]
  );

  return { selectedId, select };
}

/** The live /cart address: the stall opens with its bag open. */
export function isStallCartRoute(pathname: string | null | undefined): boolean {
  return /\/cart\/?$/i.test(pathname ?? "");
}

/** One cart per stall, kept in the buyer's browser. Previews pass no key, so nothing is kept. */
export function useStallCart(
  storageKey: string | null,
  startItems: StallCartItem[],
  startOpen: boolean,
  /** The stall's items as they are now, so a bag saved days ago shows the postage checkout will charge. */
  catalogue?: StallItemData[]
): StallCart {
  const [items, setItems] = useState<StallCartItem[]>(startItems);
  const [open, setOpen] = useState(startOpen && !storageKey);

  useEffect(() => {
    // Saved carts only exist in the browser, so they load after the first paint.
    if (!storageKey) return;
    setItems(readCart(storageKey));
    // Opened together with its items, so a full bag never shows as empty first.
    if (startOpen) setOpen(true);
  }, [storageKey, startOpen]);

  const change = useCallback(
    (next: (prev: StallCartItem[]) => StallCartItem[]) =>
      setItems((prev) => {
        const result = next(prev);
        if (storageKey) {
          try {
            window.localStorage.setItem(storageKey, JSON.stringify(result));
          } catch {
            // Private browsing: the cart still works for this visit.
          }
        }
        return result;
      }),
    [storageKey]
  );

  const bag = useMemo(() => {
    if (!catalogue?.length) return items;
    const now = new Map(catalogue.map((i) => [i.id, i]));
    return items.map((line) => {
      const item = now.get(line.id.split("|")[0]);
      return item
        ? { ...line, digital: item.digital, isDemo: item.isDemo === true, postagePounds: item.postagePounds, freePostage: item.freePostage === true }
        : { ...line, freePostage: false };
    });
  }, [items, catalogue]);

  return useMemo(
    () => ({
      items: bag,
      open,
      setOpen,
      add: (item) =>
        change((prev) =>
          prev.some((p) => p.id === item.id)
            ? prev.map((p) => (p.id === item.id ? { ...item, quantity: atMost(item, p.quantity + item.quantity) } : p))
            : [...prev, item]
        ),
      setQuantity: (id, quantity) =>
        change((prev) => prev.map((p) => (p.id === id ? { ...p, quantity: atMost(p, quantity) } : p))),
      remove: (id) => change((prev) => prev.filter((p) => p.id !== id)),
    }),
    [bag, open, change]
  );
}
