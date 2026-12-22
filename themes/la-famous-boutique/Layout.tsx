"use client";

import { isLiveEmptyStall, showsExampleContent } from "@/components/themes/stall-kit/liveEmpty";
import React, { useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ThemeFrame, useStoreLink, useStorefront, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { getThemeByCode } from "@/lib/themes/registry";
import { productPath } from "@/lib/products/handle";
import {
  buildStallCategoryTree,
  SAMPLE_STALL_CATEGORIES,
  type StallCategoryNode,
} from "@/lib/stalls/categories";
import { toStallItem, type StallItemData } from "@/lib/stalls/item";
import { resolveStallLook, stallSectionBackground, STALL_MAIN_COLOUR_KEYS, type StallLook } from "@/lib/stalls/look";
import type { PublicStallInfo } from "@/lib/stalls/publicStall";
import { type StallCartItem } from "@/components/themes/stall-kit/StallCartDrawer";
import { StallProvider, useStallCart, useStallPostageChoice, type StallContextValue } from "@/components/themes/stall-kit/StallContext";
import { StallContactSheet } from "@/components/themes/stall-kit/StallContactSheet";
import type { SectionRecord } from "@/components/themes/stall-kit/StallHome";
import "@/components/themes/stall-kit/stall.css";
import { LA_FAMOUS_PRESET, LFB_SAMPLE_PRODUCTS } from "./definition";
import { getNewArrivalIds } from "./hypeAndLooks";
import { LaFamousCartPage } from "./LaFamousCartPage";
import { LaFamousHome } from "./LaFamousHome";
import { LaFamousItemPage } from "./LaFamousItemPage";
import { LaFamousShopPage } from "./LaFamousShopPage";
import { LaFamousWishlistPage, LaFamousWishToast } from "./LaFamousWishlistPage";
import { LfbIcon } from "./icons";
import "./la-famous.css";

const NO_SECTION: SectionRecord = {};
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function sampleCartItems(): StallCartItem[] {
  return (LA_FAMOUS_PRESET.sample.cartItems ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    pricePounds: c.price,
    postagePounds: c.postage,
    image: c.image,
    meta: c.meta,
    quantity: 1,
  }));
}

function sampleItemToStall(id?: string | null): { item: StallItemData; soldOutSizes: string[]; colours: Array<{ name: string; hex: string }> } {
  const found =
    LFB_SAMPLE_PRODUCTS.find((p) => p.id === (id || "").toLowerCase()) ??
    LFB_SAMPLE_PRODUCTS.find((p) => p.id === "sienna") ??
    LFB_SAMPLE_PRODUCTS[0];
  return {
    item: {
      id: found.id,
      handle: found.id,
      title: found.title,
      category: found.category,
      pricePounds: found.price,
      wasPounds: null,
      postagePounds: 3.95,
      postageService: "UK Standard",
      stock: 10,
      oneOfOne: false,
      acceptOffers: true,
      digital: false,
      pinned: true,
      sizes: found.sizes,
      colours: found.colours.map((c) => c.name),
      size: "S",
      condition: "New",
      facts: [],
      description: found.details,
      photos: found.gallery ?? [found.image],
    },
    soldOutSizes: found.soldOutSizes ?? [],
    colours: found.colours,
  };
}

export function buildLaFamousSampleHref(opts: {
  id: string;
  isPreview: boolean;
  homeHref: string;
  previewHref: (view: string, id?: string) => string;
}): string {
  if (opts.isPreview) return opts.previewHref("product", opts.id);
  const base = opts.homeHref || "/";
  return `${base}${base.includes("?") ? "&" : "?"}sample=${encodeURIComponent(opts.id)}`;
}

function LaFamousInner({ look, props }: { look: StallLook; props: ThemeLayoutProps }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const buildLink = useStoreLink();
  const { sections, subdomain } = useStorefront();
  const isPreview = Boolean(props.isPreview);
  const store = (props.store ?? {}) as unknown as Record<string, unknown>;
  const stall = (store.stall ?? null) as PublicStallInfo | null;
  const settings = (props.settings ?? {}) as Record<string, unknown>;

  const list = sections as unknown as SectionRecord[];
  const byId = useMemo(() => new Map(list.map((s) => [String(s?.id ?? ""), s])), [list]);
  const sec = (id: string) => byId.get(id) ?? NO_SECTION;

  const items = useMemo(() => {
    if (!stall) return [];
    const names = new Map((props.categories ?? []).map((c) => [String(c.id), c.name]));
    return (props.products ?? []).map((p) => toStallItem(p, names, undefined, stall));
  }, [stall, props.products, props.categories]);

  const isLiveEmpty = isLiveEmptyStall({ stall, isPreview, itemCount: items.length });
  const isSample = showsExampleContent({ stall, isPreview, itemCount: items.length });

  const categoryTree: StallCategoryNode[] = useMemo(() => {
    if (isSample) return SAMPLE_STALL_CATEGORIES;
    const fromDb = buildStallCategoryTree(props.categories ?? []);
    if (fromDb.length > 0) return fromDb;
    const flatNames = [...new Set(items.map((i) => i.category).filter(Boolean))];
    if (flatNames.length > 0) {
      return flatNames.map((n, idx) => ({
        id: `flat-${idx}`,
        name: n,
        slug: n.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        sortOrder: idx + 1,
        children: [],
      }));
    }
    return [];
  }, [isSample, props.categories, items]);

  const name = isSample
    ? LA_FAMOUS_PRESET.sample.stallName
    : str(store.name) || LA_FAMOUS_PRESET.sample.stallName;
  const location = stall?.location ?? LA_FAMOUS_PRESET.sample.location;
  const avatar = str(store.logo_url) || LA_FAMOUS_PRESET.sample.avatarImage;

  const previewHref = (view: string, id?: string) => {
    const params = new URLSearchParams(search?.toString() ?? "");
    for (const key of ["pf", "page", "item"]) params.delete(key);
    if (view) params.set("pf", view);
    if (id) params.set("item", id);
    const query = params.toString();
    return `/theme-preview/${LA_FAMOUS_PRESET.code}${query ? `?${query}` : ""}`;
  };

  const homeBase = buildLink("/");
  const itemHref = (item: StallItemData) =>
    isPreview ? previewHref("product", item.id) : buildLink(productPath({ id: item.id, handle: item.handle }));
  const sampleHref = (id: string) =>
    buildLaFamousSampleHref({
      id,
      isPreview,
      homeHref: homeBase,
      previewHref,
    });

  const [cartMessaging, setCartMessaging] = useState(false);

  const view = isPreview ? search?.get("pf") || search?.get("page") || "" : "";
  const sampleSlug = !isPreview && isLiveEmpty ? search?.get("sample")?.trim() || "" : "";
  const isShopRoute = Boolean(pathname?.match(/\/shop\/?$/i));
  const showShopPage = view === "shop" || (!isPreview && isShopRoute);
  const isCartRoute = Boolean(pathname?.match(/\/cart\/?$/i));
  const cartView = view === "cart" || view === "cart-empty";
  const showCartPage = cartView || (!isPreview && isCartRoute);
  const showWishlistPage = view === "wishlist" || (!isPreview && Boolean(pathname?.match(/\/wishlist\/?$/i)));
  const cartHref = isPreview ? previewHref("cart") : buildLink("/cart");
  const startItems = useMemo(
    () => (isPreview && view !== "cart-empty" ? sampleCartItems() : []),
    [isPreview, view]
  );
  const cart = useStallCart(isPreview ? null : `pixeo-stall-cart-${subdomain}`, startItems, false, items);
  const postageChoice = useStallPostageChoice(isPreview ? null : `pixeo-stall-postage-${subdomain}`);

  const context: StallContextValue = {
    storeId: !isPreview && store.id ? String(store.id) : null,
    look,
    stall,
    name,
    location,
    avatar,
    homeHref: isPreview ? previewHref("") : buildLink("/"),
    isPreview,
    isSample,
    isLiveEmpty,
    isDemo: false,
    hideBranding: sec("footer").hideBranding === true && (stall ? stall.canHideBranding : true),
    reportLabel: str(sec("footer").reportLabel) || "Report stall",
    lookbook: false,
    postage: {
      services: stall ? stall.shipping?.services ?? [] : LA_FAMOUS_PRESET.sample.shippingServices ?? [],
      freeOverMinor: stall?.shipping?.freeOverMinor ?? null,
      ...postageChoice,
    },
    sectionStyle: (id) => stallSectionBackground(sec(id), look) as React.CSSProperties | undefined,
    cart,
  };

  const productSlug = useMemo(() => {
    if (!pathname) return null;
    const match = pathname.match(/\/product\/([^/?#]+)/i);
    if (!match?.[1]) return null;
    try {
      return decodeURIComponent(match[1]).toLowerCase();
    } catch {
      return match[1].toLowerCase();
    }
  }, [pathname]);

  const catalogCount = byId.get("catalog")?.count;
  const newArrivalIds = useMemo(
    () => getNewArrivalIds(items, catalogCount),
    [items, catalogCount]
  );

  const liveProduct = useMemo(() => {
    if (isPreview || !productSlug || items.length === 0) return null;
    return items.find((i) => i.handle.toLowerCase() === productSlug || i.id.toLowerCase() === productSlug) ?? null;
  }, [isPreview, productSlug, items]);

  let page: React.ReactNode;
  if (showShopPage) {
    const shopSectionType = "stall_shop" as const;
    switch (shopSectionType) {
      case "stall_shop":
        page = (
          <LaFamousShopPage
            items={items}
            categories={categoryTree}
            sec={sec}
            itemHref={itemHref}
            cartHref={cartHref}
            initialCategory={search?.get("cat")?.trim() ?? ""}
          />
        );
        break;
    }
  } else if (showCartPage) {
    const cartSectionType = "lfb_cart_page" as const;
    switch (cartSectionType) {
      case "lfb_cart_page":
        page = (
          <LaFamousCartPage
            categories={categoryTree}
            sec={sec}
            cartHref={cartHref}
            onMessageSeller={() => setCartMessaging(true)}
          />
        );
        break;
    }
  } else if (showWishlistPage) {
    const wishlistSectionType = "lfb_wishlist_page" as const;
    switch (wishlistSectionType) {
      case "lfb_wishlist_page":
        page = (
          <LaFamousWishlistPage
            items={items}
            categories={categoryTree}
            sec={sec}
            itemHref={itemHref}
            sampleHref={sampleHref}
            cartHref={cartHref}
          >
            {props.children}
          </LaFamousWishlistPage>
        );
        break;
    }
  } else if (view === "product" || sampleSlug) {
    const picked = sampleItemToStall(view === "product" ? search?.get("item") : sampleSlug);
    const similar = LFB_SAMPLE_PRODUCTS.filter((p) => p.id !== picked.item.id)
      .slice(0, 3)
      .map((p) => ({
        id: p.id,
        title: p.title,
        pricePounds: p.price,
        image: p.image,
        href: sampleHref(p.id),
      }));
    const itemSectionType = "lfb_item_page" as const;
    switch (itemSectionType) {
      case "lfb_item_page":
        page = (
          <LaFamousItemPage
            item={picked.item}
            soldOutSizes={picked.soldOutSizes}
            colours={picked.colours}
            similarItems={similar}
            categories={categoryTree}
            sec={sec}
            itemHref={itemHref}
            cartHref={cartHref}
            isNew={Boolean(LFB_SAMPLE_PRODUCTS.find((p) => p.id === picked.item.id)?.isNew)}
            isSampleView={!isPreview && isLiveEmpty}
          />
        );
        break;
    }
  } else if (liveProduct) {
    const directOffer = (props as { acceptedOffer?: import("@/lib/stalls/itemChoice").StallAcceptedOffer | null }).acceptedOffer;
    const childProps = React.isValidElement(props.children)
      ? (props.children.props as {
          acceptedOffer?: import("@/lib/stalls/itemChoice").StallAcceptedOffer | null;
          reviews?: import("@/components/themes/stall-kit/StallItemPage").StallItemReview[];
        })
      : null;
    const similar = items
      .filter((i) => i.id !== liveProduct.id)
      .slice(0, 3)
      .map((i) => ({
        id: i.id,
        title: i.title,
        pricePounds: i.pricePounds,
        priceFrom: i.priceFrom,
        image: i.photos[0] ?? "",
        href: itemHref(i),
      }));
    page = (
      <LaFamousItemPage
        item={liveProduct}
        similarItems={similar}
        categories={categoryTree}
        sec={sec}
        itemHref={itemHref}
        cartHref={cartHref}
        isNew={newArrivalIds.has(liveProduct.id)}
        acceptedOffer={directOffer !== undefined ? directOffer : (childProps?.acceptedOffer ?? null)}
        reviews={childProps?.reviews}
      />
    );
  } else if (props.children) {
    page = props.children;
  } else {
    page = (
      <LaFamousHome
        items={items}
        categories={categoryTree}
        sec={sec}
        itemHref={itemHref}
        sampleHref={sampleHref}
        cartHref={cartHref}
      />
    );
  }

  const extraVars = {
    ...(look.vars as React.CSSProperties),
    ...(typeof settings["la-famous-boutique_pickedColor"] === "string" && settings["la-famous-boutique_pickedColor"]
      ? { "--lfb-picked-token": settings["la-famous-boutique_pickedColor"] }
      : {}),
    ...(typeof settings["la-famous-boutique_campaignColor"] === "string" && settings["la-famous-boutique_campaignColor"]
      ? { "--lfb-campaign-token": settings["la-famous-boutique_campaignColor"] }
      : {}),
    ...(typeof settings["la-famous-boutique_bannerKickerColor"] === "string" && settings["la-famous-boutique_bannerKickerColor"]
      ? { "--lfb-kicker-token": settings["la-famous-boutique_bannerKickerColor"] }
      : {}),
  } as React.CSSProperties;

  return (
    <StallProvider value={context}>
      <div className="pc-stall-root lfb-root" data-stall-theme="la-famous-boutique" style={extraVars} {...look.attrs}>
        {page}
        {!showCartPage && cart.open ? (
          <div className="lfb-added-toast" role="status" aria-live="polite">
            <span>Added to bag</span>
            <a href={cartHref} className="lfb-added-view">
              View bag
            </a>
            <button
              type="button"
              className="lfb-added-x"
              aria-label="Dismiss"
              onClick={() => cart.setOpen(false)}
            >
              <LfbIcon name="close-x" />
            </button>
          </div>
        ) : null}
        {!showWishlistPage && !(cart.open && !showCartPage) ? <LaFamousWishToast /> : null}
        {showCartPage ? (
          <StallContactSheet mode={cartMessaging ? "message" : null} onClose={() => setCartMessaging(false)} />
        ) : null}
      </div>
    </StallProvider>
  );
}

export default function LaFamousLayout(props: ThemeLayoutProps) {
  const themeDef = getThemeByCode(LA_FAMOUS_PRESET.code);
  const look = useMemo(
    () => (themeDef ? resolveStallLook(themeDef, (props.settings ?? {}) as Record<string, unknown>) : null),
    [themeDef, props.settings]
  );
  const settings = useMemo(
    () => ({
      ...props.settings,
      ...(look ? Object.fromEntries(STALL_MAIN_COLOUR_KEYS.map((k) => [k, look.colours[k]])) : {}),
      colorMode: look?.mode,
    }),
    [props.settings, look]
  );
  if (!look) return null;
  return (
    <ThemeFrame {...props} settings={settings as ThemeLayoutProps["settings"]}>
      <LaFamousInner look={look} props={props} />
    </ThemeFrame>
  );
}
