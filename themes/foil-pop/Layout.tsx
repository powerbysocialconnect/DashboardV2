"use client";

import { isLiveEmptyStall } from "@/components/themes/stall-kit/liveEmpty";
import React, { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ThemeFrame, useStoreLink, useStorefront, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { getThemeByCode } from "@/lib/themes/registry";
import { productPath } from "@/lib/products/handle";
import { buildStallThemeCategoryTree, type StallCategoryRow } from "@/lib/stalls/categories";
import { isSamplePinned, sampleMoreItems, toStallItem, type StallItemData } from "@/lib/stalls/item";
import { stallCardPostageMajor } from "@/lib/stalls/shipping";
import { resolveStallLook, stallSectionBackground, STALL_MAIN_COLOUR_KEYS, type StallLook } from "@/lib/stalls/look";
import type { PublicStallInfo } from "@/lib/stalls/publicStall";
import type { StallCartItem } from "@/components/themes/stall-kit/StallCartDrawer";
import { StallProvider, isStallCartRoute, useStallCart, useStallPostageChoice, type StallContextValue } from "@/components/themes/stall-kit/StallContext";
import type { SectionRecord } from "@/components/themes/stall-kit/StallHome";
import "@/components/themes/stall-kit/stall.css";
import { FOIL_POP_PRESET } from "./definition";
import { FoilCart } from "./FoilCart";
import { StallFooter, StallMasthead } from "@/components/themes/stall-kit/StallParts";
import { StallShopPage } from "@/components/themes/stall-kit/StallShopPage";
import { FoilHome } from "./FoilHome";
import type { FoilHeaderText } from "./FoilHeader";
import { worded } from "./FoilParts";
import { FoilItemPage, type FoilItemText, type FoilMoreItem } from "./FoilItemPage";
import { siteWords } from "@/lib/stalls/siteWords";
import "./foil-pop.css";

const NO_SECTION: SectionRecord = {};
const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function sampleCartItems(): StallCartItem[] {
  return (FOIL_POP_PRESET.sample.cartItems ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    pricePounds: c.price,
    postagePounds: c.postage,
    image: c.image,
    meta: c.meta,
    quantity: 1,
  }));
}

/** The demo item page shows the pinned item, built from the fields the owner edits. */
function samplePinnedItem(pinned: SectionRecord, secondPhoto: string): StallItemData {
  const s = FOIL_POP_PRESET.sample;
  const own = str(pinned.image);
  // The demo item page opens on its own angled photo, as designed; an owner's picture replaces it.
  const photo = own && own !== s.pinnedImage ? own : "/themes/foil-pop/item-gallery/bag-three-quarter.webp";
  return {
    id: "pinned",
    handle: "pinned",
    title: str(pinned.title) || s.pinnedTitle,
    category: s.pinnedCategory,
    pricePounds: Number(pinned.price ?? s.pinnedPrice),
    wasPounds: null,
    postagePounds: Number(pinned.postage ?? s.pinnedPostage),
    postageService: s.pinnedPostageService,
    stock: 1,
    oneOfOne: true,
    acceptOffers: false,
    digital: false,
    pinned: true,
    sizes: [],
    colours: ["Silver"],
    size: s.pinnedSize,
    condition: s.pinnedCondition,
    facts: [],
    description: s.pinnedDescription,
    photos: [photo, secondPhoto].filter(Boolean),
  };
}

function FoilPopInner({ look, props }: { look: StallLook; props: ThemeLayoutProps }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const buildLink = useStoreLink();
  const { sections, subdomain } = useStorefront();
  const isPreview = Boolean(props.isPreview);
  const store = (props.store ?? {}) as unknown as Record<string, unknown>;
  // The public demo pages (/stalls/<theme>) set this to their own path, so links stay on the demo.
  const demoBase = typeof store.stallDemoBase === "string" && store.stallDemoBase.startsWith("/") ? store.stallDemoBase : null;
  const stall = (store.stall ?? null) as PublicStallInfo | null;
  const { sample } = FOIL_POP_PRESET;

  const list = sections as unknown as SectionRecord[];
  const byId = useMemo(() => new Map(list.map((s) => [String(s?.id ?? ""), s])), [list]);
  const sec = (id: string) => byId.get(id) ?? NO_SECTION;

  const items = useMemo(() => {
    if (!stall) return [];
    const names = new Map((props.categories ?? []).map((c) => [String(c.id), c.name]));
    return (props.products ?? []).map((p) => toStallItem(p, names, undefined, stall));
  }, [stall, props.products, props.categories]);
  const isSample = items.length === 0;
  // A live stall with no items keeps its demo photo only; see FoilHome.
  const isLiveEmpty = isLiveEmptyStall({ stall, isPreview, itemCount: items.length });

  const pick = (value: unknown, example: string, fromStall = "") => {
    const own = str(value);
    if (own && own !== example.trim()) return own;
    return fromStall || (isSample && !stall ? example : "");
  };

  const profile = sec("profile");
  const storeName = str(store.name);
  const name = pick(profile.stallName, sample.stallName, stall ? storeName : "") || storeName || sample.stallName;
  const location = pick(profile.location, sample.location, stall?.location);
  const ownAvatar = str(profile.avatarImage);
  const avatar =
    ownAvatar && ownAvatar !== sample.avatarImage
      ? ownAvatar
      : (stall ? str(store.logo_url) : "") || (isSample || ownAvatar === sample.avatarImage ? sample.avatarImage : "");

  const previewHref = (view: string, id?: string) => {
    const params = new URLSearchParams(search?.toString() ?? "");
    for (const key of ["pf", "page", "item", "cat"]) params.delete(key);
    if (view) params.set("pf", view);
    if (id) params.set("item", id);
    const query = params.toString();
    return `${demoBase ?? `/theme-preview/${FOIL_POP_PRESET.code}`}${query ? `?${query}` : ""}`;
  };
  const itemHref = (item: StallItemData) =>
    isPreview ? previewHref("product", item.id) : buildLink(productPath({ id: item.id, handle: item.handle }));
  const sampleHref = isPreview && !stall ? previewHref("product") : null;
  const homeHref = isPreview ? previewHref("") : buildLink("/");

  const view = isPreview ? search?.get("pf") || search?.get("page") || "" : "";
  const isShopRoute = Boolean(pathname?.match(/\/shop\/?$/i));
  const showShopPage = view === "shop" || (!isPreview && isShopRoute);
  const cartView = view === "cart" || view === "cart-empty";
  const startItems = useMemo(() => (view === "cart" ? sampleCartItems() : []), [view]);
  const cart = useStallCart(isPreview ? null : `pixeo-stall-cart-${subdomain}`, startItems, cartView || (!isPreview && isStallCartRoute(pathname)), items);
  const postageChoice = useStallPostageChoice(isPreview ? null : `pixeo-stall-postage-${subdomain}`);

  // ── Which item page, if any ──────────────────────────────────────────────
  const slug = useMemo(() => {
    const match = pathname?.match(/\/product\/([^/?#]+)/i);
    if (!match?.[1]) return "";
    try {
      return decodeURIComponent(match[1]).toLowerCase();
    } catch {
      return match[1].toLowerCase();
    }
  }, [pathname]);
  const liveItem =
    !isPreview && slug ? items.find((i) => i.handle.toLowerCase() === slug || i.id.toLowerCase() === slug) ?? null : null;
  // The cart preview opens over the home page, as designed.
  const previewItemView = view === "product";
  const previewItem = previewItemView
    ? items.find((i) => i.id === search?.get("item")) ?? items.find((i) => i.pinned) ?? items[0] ?? null
    : null;
  // A live stall with no items never opens an example product page.
  const demoItemPage = previewItemView && !previewItem && !isLiveEmpty;
  // An accepted-offer link keeps the shared item page, which knows the agreed price.
  const shownItem = previewItemView ? previewItem : search?.get("offer") ? null : liveItem;

  const services = stall ? stall.shipping?.services ?? [] : sample.shippingServices ?? [];

  // The heavy headline belongs to the theme's starting font; a font the owner picks is used everywhere.
  const heroFont = look.headingFont === FOIL_POP_PRESET.look.headingFont ? { "--fp-hero-font": '"Arial Black", "Archivo Black", Arial, sans-serif' } : {};

  // A new stall that still has the theme's pinned item lists its category first, like the demo.
  const pinnedFirst = items.some((i) => isSamplePinned(i, sample)) ? [sample.pinnedCategory] : [];

  const context: StallContextValue = {
    storeId: !isPreview && store.id ? String(store.id) : null,
    look,
    stall,
    name,
    location,
    avatar,
    homeHref,
    isPreview,
    isSample,
    isLiveEmpty,
    isDemo: demoBase !== null,
    hideBranding: sec("footer").hideBranding === true && (stall ? stall.canHideBranding : true),
    reportLabel: siteWords(Boolean(stall?.storeCheckout))("Report stall", str(sec("footer").reportLabel) || undefined),
    lookbook: false,
    postage: { services, freeOverMinor: stall?.shipping?.freeOverMinor ?? null, ...postageChoice },
    categories: buildStallThemeCategoryTree({
      dbCategories: (props.categories ?? []) as StallCategoryRow[],
      flatNames: stall
        ? [...pinnedFirst, ...items.map((i) => i.category)]
        : [
            sample.pinnedCategory ?? "",
            ...((Array.isArray(sec("catalog").items) ? sec("catalog").items : sample.items) as Array<Record<string, unknown>>).map((r) => str(r.category)),
          ],
      themeCode: "foil-pop",
      isSample,
    }),
    sectionStyle: (id) => stallSectionBackground(sec(id), look) as React.CSSProperties | undefined,
    cart,
  };

  // ── Wording ──────────────────────────────────────────────────────────────
  const link = stall && subdomain ? `${subdomain}.pixeocommerce.com` : str(sec("share_stall").displayUrl) || sample.shareUrl;
  const headerSec = sec("header");
  const catalog = sec("catalog");
  const rows = (Array.isArray(catalog.items) ? catalog.items : sample.items) as unknown as Array<Record<string, unknown>>;
  // A real stall only ever lists its own categories.
  // The demo lists the pinned item's category first, as designed.
  const categories = [
    ...new Set((stall ? [...pinnedFirst, ...items.map((i) => i.category)] : [sample.pinnedCategory ?? "", ...rows.map((r) => str(r.category))]).filter(Boolean)),
  ];
  const header: FoilHeaderText = {
    logo:
      typeof headerSec.logoImage === "string" && headerSec.logoImage !== sample.avatarImage
        ? headerSec.logoImage
        : avatar,
    items: worded(headerSec.itemsLabel, "Items", "Items", Boolean(stall)) || "Items",
    allItems: worded(headerSec.allItemsLabel, "All items", "All items", Boolean(stall)) || "All items",
    categories,
    address: `https://${link}`,
    sampleBadge: isSample && !isLiveEmpty && headerSec.showSampleBadge === true,
  };

  const itemSec = sec("item_page");
  const real = Boolean(stall);
  const w = (key: string, demo: string, live = demo) => worded(itemSec[key], demo, live, real);
  // The theme's own item, untouched, keeps the demo's words; the seller's items get neutral ones.
  const demoWords = !real || isSamplePinned(shownItem, sample);
  const itemWord = (key: string, demo: string, live: string) => {
    const own = str(itemSec[key]);
    return demoWords && (!own || own === live) ? demo : w(key, demo, live);
  };
  const text: FoilItemText = {
    eyebrow: itemWord("eyebrow", "Y2K accessories", ""),
    detailsHeading: itemWord("detailsHeading", "Bag details", "Item details"),
    thumbCaption: demoWords ? itemWord("thumbCaption", "Zip and hardware", "") : "",
    addLabel: w("addLabel", "Add to cart"),
    messageLabel: w("messageLabel", "Message seller"),
    reportItemLabel: w("reportItemLabel", "Report item"),
    moreHeading: siteWords(Boolean(stall?.storeCheckout))("More from this stall", w("moreHeading", "More from this stall")),
    postageHeading: w("postageHeading", "Postage"),
    offerLabel: w("offerLabel", "Make an offer"),
  };
  const cartText = {
    cartHeading: w("cartHeading", "Your cart"),
    checkoutLabel: w("checkoutLabel", "Checkout"),
    postageHeading: text.postageHeading,
    emptyHeading: w("emptyHeading", "Your cart is empty."),
    keepBrowsingLabel: w("keepBrowsingLabel", "Keep browsing"),
  };

  let page: React.ReactNode;
  if (showShopPage) {
    const shopSec = sec("shop_page");
    const shopItems: StallItemData[] = isSample
      ? (FOIL_POP_PRESET.sample.items ?? []).map((m) => ({
          id: m.id, handle: m.id, title: m.title, category: m.category ?? "",
          pricePounds: m.price, wasPounds: null, postagePounds: FOIL_POP_PRESET.sample.pinnedPostage,
          postageService: FOIL_POP_PRESET.sample.pinnedPostageService, stock: m.sold ? 0 : 1,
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
  } else if (shownItem || demoItemPage) {
    let more: FoilMoreItem[];
    if (isSample) {
      more = sampleMoreItems(sample, rows).map((r, i) => ({
        id: str(r.id) || `sample-${i}`,
        title: str(r.title) || "Sample item",
        meta: str(r.size) || str(r.condition),
        image: str(r.image),
        href: previewHref("product"),
        price: Number(r.price) || 0,
        postage: r.postage,
        sold: r.sold === true,
      }));
    } else {
      more = items
        .filter((i) => i.id !== shownItem?.id)
        .sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0))
        .slice(0, 3)
        .map((i) => ({
          id: i.id,
          title: i.title,
          meta: i.size || i.condition,
          image: i.photos[0] ?? "",
          href: itemHref(i),
          price: i.pricePounds,
          postage: stallCardPostageMajor(i, context.postage ?? stall?.shipping),
          was: i.wasPounds,
          digital: i.digital,
          sold: i.stock <= 0,
        }));
    }
    const secondPhoto =
      typeof itemSec.secondPhoto === "string" ? itemSec.secondPhoto : "/themes/foil-pop/item-gallery/zipper.webp";
    const item = shownItem ?? samplePinnedItem(sec("pinned_item"), secondPhoto);
    page = <FoilItemPage key={item.id} item={item} moreItems={more} header={header} text={text} />;
  } else if (props.children) {
    page = props.children;
  } else {
    page = (
      <FoilHome
        preset={FOIL_POP_PRESET}
        items={items}
        sections={list}
        sec={sec}
        pick={pick}
        header={header}
        link={link}
        itemHref={itemHref}
        sampleHref={sampleHref}
        initialCategory={search?.get("cat") ?? ""}
      />
    );
  }

  return (
    <StallProvider value={context}>
      <div className="pc-stall-root fp-root" data-stall-theme="foil-pop" style={{ ...look.vars, ...heroFont } as React.CSSProperties} {...look.attrs}>
        {look.pageBackground === "photo" ? (
          <div className="pc-stall-bg-photo" aria-hidden="true">
            <div className="pc-stall-bg-scrim" />
          </div>
        ) : null}
        {page}
        <FoilCart text={cartText} />
      </div>
    </StallProvider>
  );
}

export default function FoilPopLayout(props: ThemeLayoutProps) {
  const themeDef = getThemeByCode(FOIL_POP_PRESET.code);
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
      <FoilPopInner look={look} props={props} />
    </ThemeFrame>
  );
}
