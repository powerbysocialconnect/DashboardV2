"use client";

import { isLiveEmptyStall, showsExampleContent } from "@/components/themes/stall-kit/liveEmpty";
import React, { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ThemeFrame, useStoreLink, useStorefront, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { getThemeByCode } from "@/lib/themes/registry";
import { productPath } from "@/lib/products/handle";
import { buildStallThemeCategoryTree, type StallCategoryRow } from "@/lib/stalls/categories";
import { toStallItem, type StallItemData } from "@/lib/stalls/item";
import { stallCardPostageMajor } from "@/lib/stalls/shipping";
import { resolveStallLook, stallSectionBackground, STALL_MAIN_COLOUR_KEYS, type StallLook } from "@/lib/stalls/look";
import type { PublicStallInfo } from "@/lib/stalls/publicStall";
import { StallCartDrawer, type StallCartItem } from "@/components/themes/stall-kit/StallCartDrawer";
import { StallProvider, isStallCartRoute, useStallCart, useStallPostageChoice, type StallContextValue } from "@/components/themes/stall-kit/StallContext";
import type { SectionRecord } from "@/components/themes/stall-kit/StallHome";
import "@/components/themes/stall-kit/stall.css";
import { ROSE_REVERIE_PRESET } from "./definition";
import { resolveRoseChromeCopy } from "./copy";
import { StallFooter, StallMasthead } from "@/components/themes/stall-kit/StallParts";
import { StallShopPage } from "@/components/themes/stall-kit/StallShopPage";
import { RoseReverieHome } from "./RoseReverieHome";
import { RoseReverieItemPage } from "./RoseReverieItemPage";
import { siteWords } from "@/lib/stalls/siteWords";
import "./rose-reverie.css";

const NO_SECTION: SectionRecord = {};
const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function sampleCartItems(): StallCartItem[] {
  const { sample } = ROSE_REVERIE_PRESET;
  return (sample.cartItems ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    pricePounds: c.price,
    postagePounds: c.postage,
    image: c.image,
    meta: c.meta,
    quantity: 1,
  }));
}

function samplePinnedItem(): StallItemData {
  const s = ROSE_REVERIE_PRESET.sample;
  return {
    id: "pinned",
    handle: "pinned",
    title: s.pinnedTitle,
    category: s.pinnedCategory,
    pricePounds: s.pinnedPrice,
    wasPounds: null,
    postagePounds: s.pinnedPostage,
    postageService: s.pinnedPostageService,
    stock: 1,
    oneOfOne: true,
    acceptOffers: true,
    digital: false,
    pinned: true,
    sizes: ["UK 10"],
    colours: ["Rose pink"],
    size: s.pinnedSize,
    condition: s.pinnedCondition,
    facts: s.pinnedFacts ?? [],
    description: s.pinnedDescription,
    photos: s.pinnedGallery,
  };
}

function RoseReverieInner({ look, props }: { look: StallLook; props: ThemeLayoutProps }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const buildLink = useStoreLink();
  const { sections, subdomain } = useStorefront();
  const isPreview = Boolean(props.isPreview);
  const store = (props.store ?? {}) as unknown as Record<string, unknown>;
  // The public demo pages (/stalls/<theme>) set this to their own path, so links stay on the demo.
  const demoBase = typeof store.stallDemoBase === "string" && store.stallDemoBase.startsWith("/") ? store.stallDemoBase : null;
  const stall = (store.stall ?? null) as PublicStallInfo | null;
  const { sample } = ROSE_REVERIE_PRESET;

  const list = sections as unknown as SectionRecord[];
  const byId = useMemo(() => new Map(list.map((s) => [String(s?.id ?? ""), s])), [list]);
  const sec = (id: string) => byId.get(id) ?? NO_SECTION;

  const items = useMemo(() => {
    if (!stall) return [];
    const names = new Map((props.categories ?? []).map((c) => [String(c.id), c.name]));
    return (props.products ?? []).map((p) => toStallItem(p, names, undefined, stall));
  }, [stall, props.products, props.categories]);
  // A live stall with no items keeps the example photos and layout, but never example prices, names or links.
  const isLiveEmpty = isLiveEmptyStall({ stall, isPreview, itemCount: items.length });
  const isSample = showsExampleContent({ stall, isPreview, itemCount: items.length });

  const pick = (value: unknown, example: string, fromStall = "") => {
    const own = str(value);
    if (own && own !== example.trim()) return own;
    return fromStall || (isSample ? example : "");
  };

  const storeName = str(store.name);
  const name =
    pick(sec("profile").stallName, sample.stallName, stall ? storeName : "") || storeName || sample.stallName;
  const location = pick(sec("profile").location, sample.location, stall?.location);
  const ownAvatar = str(sec("profile").avatarImage);
  const avatar =
    ownAvatar && ownAvatar !== sample.avatarImage
      ? ownAvatar
      : (stall ? str(store.logo_url) : "") || (isSample ? sample.avatarImage : "");

  const previewHref = (view: string, id?: string) => {
    const params = new URLSearchParams(search?.toString() ?? "");
    for (const key of ["pf", "page", "item"]) params.delete(key);
    if (view) params.set("pf", view);
    if (id) params.set("item", id);
    const query = params.toString();
    return `${demoBase ?? `/theme-preview/${ROSE_REVERIE_PRESET.code}`}${query ? `?${query}` : ""}`;
  };
  const itemHref = (item: StallItemData) =>
    isPreview ? previewHref("product", item.id) : buildLink(productPath({ id: item.id, handle: item.handle }));

  const view = isPreview ? search?.get("pf") || search?.get("page") || "" : "";
  const isShopRoute = Boolean(pathname?.match(/\/shop\/?$/i));
  const showShopPage = view === "shop" || (!isPreview && isShopRoute);
  const cartView = view === "cart" || view === "cart-empty";
  const startItems = useMemo(
    () => (isPreview && view !== "cart-empty" ? sampleCartItems() : []),
    [isPreview, view]
  );
  const cart = useStallCart(isPreview ? null : `pixeo-stall-cart-${subdomain}`, startItems, cartView || (!isPreview && isStallCartRoute(pathname)), items);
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
    isDemo: demoBase !== null,
    hideBranding: sec("footer").hideBranding === true && (stall ? stall.canHideBranding : true),
    reportLabel: siteWords(Boolean(stall?.storeCheckout))("Report stall", str(sec("footer").reportLabel) || undefined),
    lookbook: false,
    postage: {
      services: stall ? stall.shipping?.services ?? [] : sample.shippingServices ?? [],
      freeOverMinor: stall?.shipping?.freeOverMinor ?? null,
      ...postageChoice,
    },
    categories: buildStallThemeCategoryTree({
      dbCategories: (props.categories ?? []) as StallCategoryRow[],
      flatNames: isSample ? sample.categories : items.map((i) => i.category),
      themeCode: "rose-reverie",
      isSample,
    }),
    sectionStyle: (id) => stallSectionBackground(sec(id), look) as React.CSSProperties | undefined,
    cart,
  };

  const announcementSec = sec("announcement_bar");
  const announcementEnabled = announcementSec.enabled !== false;
  const itemCategories = useMemo(
    () => [...new Set(items.map((i) => i.category.trim()).filter(Boolean))],
    [items]
  );
  const { announcementText, sellerName, navCategories } = resolveRoseChromeCopy({
    announcementSec,
    profileSec: sec("profile"),
    isSample,
    stallName: name,
    say: siteWords(Boolean(stall?.storeCheckout)),
    itemCategories,
  });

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

  const liveProduct = useMemo(() => {
    if (isPreview || !productSlug || items.length === 0) return null;
    return (
      items.find(
        (i) => i.handle.toLowerCase() === productSlug || i.id.toLowerCase() === productSlug
      ) ?? null
    );
  }, [isPreview, productSlug, items]);

  const hasAcceptedOfferParam = Boolean(search?.get("offer"));

  let page: React.ReactNode;
  if (showShopPage) {
    const shopSec = sec("shop_page");
    const shopItems: StallItemData[] = isSample
      ? (ROSE_REVERIE_PRESET.sample.items ?? []).map((m) => ({
          id: m.id, handle: m.id, title: m.title, category: m.category ?? "",
          pricePounds: m.price, wasPounds: null, postagePounds: ROSE_REVERIE_PRESET.sample.pinnedPostage,
          postageService: ROSE_REVERIE_PRESET.sample.pinnedPostageService, stock: m.sold ? 0 : 1,
          oneOfOne: false, acceptOffers: false, digital: false, pinned: false,
          sizes: [], colours: [], size: "", condition: "", facts: [], description: "",
          photos: m.image ? [m.image] : [],
        }))
      : items;
    const sectionType = "stall_shop" as const;
    switch (sectionType) {
      case "stall_shop":
        page = (
          <div className="pc-stall-main">
            <StallMasthead back />
            <main>
              <StallShopPage items={shopItems} categories={context.categories ?? []} itemHref={itemHref} heading={str(shopSec.heading) || "Shop all"} initialCategory={search?.get("cat")?.trim() ?? ""} showSort={shopSec.showSort !== false} pageSize={typeof shopSec.pageSize === "number" && shopSec.pageSize > 0 ? shopSec.pageSize : 24} />
            </main>
            <StallFooter reportLabel={siteWords(Boolean(stall?.storeCheckout))("Report stall", str(sec("footer").reportLabel) || undefined)} />
          </div>
        );
        break;
    }
  } else if ((cartView || view === "product") && !isLiveEmpty) {
    const wanted =
      items.find((i) => i.id === search?.get("item")) ?? items.find((i) => i.pinned) ?? items[0] ?? null;
    const more = isSample
      ? [
          {
            id: "petal-mini-bag",
            title: "Petal Mini Bag",
            image: "/themes/rose-reverie/items/petal-mini.webp",
            href: previewHref("product"),
            price: 36,
            postage: 4.49,
          },
          {
            id: "satin-slingbacks",
            title: "Satin Slingbacks",
            image: "/themes/rose-reverie/items/satin-slingbacks.webp",
            href: previewHref("product"),
            price: 42,
            postage: 4.49,
          },
          {
            id: "silver-drop-earrings",
            title: "Silver Drop Earrings",
            image: "/themes/rose-reverie/items/silver-drops.webp",
            href: previewHref("product"),
            price: 24,
            postage: 4.49,
          },
        ]
      : items
          .filter((i) => i.id !== wanted?.id)
          .sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0))
          .slice(0, 3)
          .map((i) => ({
            id: i.id,
            title: i.title,
            image: i.photos[0] ?? "",
            href: itemHref(i),
            price: i.pricePounds,
            postage: stallCardPostageMajor(i, context.postage ?? stall?.shipping),
          }));
    page = (
      <RoseReverieItemPage
        item={wanted ?? samplePinnedItem()}
        moreItems={more}
        announcementEnabled={announcementEnabled}
        announcementText={announcementText}
        categories={navCategories}
        sellerName={sellerName}
      />
    );
  } else if (liveProduct && !hasAcceptedOfferParam) {
    const more = items
      .filter((i) => i.id !== liveProduct.id)
      .sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0))
      .slice(0, 3)
      .map((i) => ({
        id: i.id,
        title: i.title,
        image: i.photos[0] ?? "",
        href: itemHref(i),
        price: i.pricePounds,
        postage: stallCardPostageMajor(i, context.postage ?? stall?.shipping),
      }));
    page = (
      <RoseReverieItemPage
        item={liveProduct}
        moreItems={more}
        announcementEnabled={announcementEnabled}
        announcementText={announcementText}
        categories={navCategories}
        sellerName={sellerName}
      />
    );
  } else if (props.children) {
    page = props.children;
  } else {
    page = (
      <RoseReverieHome
        preset={ROSE_REVERIE_PRESET}
        items={items}
        sec={sec}
        pick={pick}
        link={stall && subdomain ? `${subdomain}.pixeocommerce.com` : str(sec("share_stall").displayUrl) || sample.shareUrl}
        itemHref={itemHref}
        sampleHref={isPreview && !stall ? previewHref("product") : null}
      />
    );
  }

  return (
    <StallProvider value={context}>
      <div className="pc-stall-root rr-root" data-stall-theme="rose-reverie" style={look.vars as React.CSSProperties} {...look.attrs}>
        {page}
        <StallCartDrawer />
      </div>
    </StallProvider>
  );
}

export default function RoseReverieLayout(props: ThemeLayoutProps) {
  const themeDef = getThemeByCode(ROSE_REVERIE_PRESET.code);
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
      <RoseReverieInner look={look} props={props} />
    </ThemeFrame>
  );
}
