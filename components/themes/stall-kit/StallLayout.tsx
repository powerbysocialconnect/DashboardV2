"use client";

import React, { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ThemeFrame, useStoreLink, useStorefront, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { getThemeByCode } from "@/lib/themes/registry";
import { productPath } from "@/lib/products/handle";
import { buildStallThemeCategoryTree, type StallCategoryRow } from "@/lib/stalls/categories";
import { sampleItemRef, sampleMoreItems, samplePinnedFacts, toStallItem, type StallItemData } from "@/lib/stalls/item";
import { resolveStallLogoUrl } from "@/lib/stalls/logo";
import { untouchedStallMark } from "@/lib/stalls/initialMark";
import { stallCardPostageMajor } from "@/lib/stalls/shipping";
import { resolveStallLook, stallSectionBackground, STALL_MAIN_COLOUR_KEYS, type StallLook } from "@/lib/stalls/look";
import type { PublicStallInfo } from "@/lib/stalls/publicStall";
import { StallCartDrawer, type StallCartItem } from "./StallCartDrawer";
import { StallProvider, isStallCartRoute, useStallCart, useStallPostageChoice, type StallContextValue } from "./StallContext";
import { StallHome, type SectionRecord } from "./StallHome";
import { StallItemPage } from "./StallItemPage";
import { StallFooter, StallMasthead } from "./StallParts";
import { StallShopPage } from "./StallShopPage";
import { isLiveEmptyStall, showsExampleContent } from "./liveEmpty";
import type { StallThemePresetOptions } from "./StallThemeDefinition";
import { siteWords } from "@/lib/stalls/siteWords";
import "./stall.css";

const NO_SECTION: SectionRecord = {};
const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function sampleCartItems(preset: StallThemePresetOptions): StallCartItem[] {
  const { sample } = preset;
  if (sample.cartItems) {
    return sample.cartItems.map((c) => ({
      id: c.id,
      name: c.name,
      pricePounds: c.price,
      postagePounds: c.postage,
      image: c.image,
      meta: c.meta,
      quantity: 1,
    }));
  }
  const second = sample.items[0];
  return [
    {
      id: "pinned",
      name: sample.pinnedTitle,
      pricePounds: sample.pinnedPrice,
      postagePounds: sample.pinnedPostage,
      image: sample.pinnedGallery[0] ?? sample.pinnedImage,
      meta: sample.pinnedOneOfOne
        ? `Size ${sample.pinnedSize} · ${sample.pinnedCondition}`
        : `${sample.pinnedSize} · ${sample.pinnedCondition}`,
      quantity: 1,
      oneOfOne: sample.pinnedOneOfOne,
    },
    {
      id: second.id,
      name: second.title,
      pricePounds: second.price,
      postagePounds: sample.pinnedPostage,
      image: second.image,
      meta: [second.size ? `Size ${second.size}` : "", second.condition ?? ""].filter(Boolean).join(" · "),
      quantity: 1,
      oneOfOne: sample.pinnedOneOfOne,
    },
  ];
}

function samplePinnedItem(preset: StallThemePresetOptions): StallItemData {
  const s = preset.sample;
  return {
    id: "pinned",
    handle: "pinned",
    title: s.pinnedTitle,
    category: s.pinnedCategory,
    pricePounds: s.itemPage?.price ?? s.pinnedPrice,
    wasPounds: s.itemPage?.wasPrice ?? null,
    postagePounds: s.pinnedPostage,
    postageService: s.pinnedPostageService,
    stock: s.pinnedOneOfOne ? 1 : 12,
    oneOfOne: s.pinnedOneOfOne,
    acceptOffers: s.acceptOffers !== false,
    digital: s.pinnedDigital,
    pinned: true,
    sizes: s.itemPage?.sizes ?? [],
    colours: s.itemPage?.colours ?? [],
    size: s.pinnedSize,
    condition: s.pinnedCondition,
    facts: samplePinnedFacts(s),
    description: s.pinnedDescription,
    photos: s.pinnedGallery,
  };
}

interface StallInnerProps {
  preset: StallThemePresetOptions;
  look: StallLook;
  props: ThemeLayoutProps;
}

function StallInner({ preset, look, props }: StallInnerProps) {
  const pathname = usePathname();
  const search = useSearchParams();
  const buildLink = useStoreLink();
  const { sections, subdomain } = useStorefront();
  const isPreview = Boolean(props.isPreview);
  const store = (props.store ?? {}) as unknown as Record<string, unknown>;
  // The public demo pages (/stalls/<theme>) set this to their own path, so links stay on the demo.
  const demoBase = typeof store.stallDemoBase === "string" && store.stallDemoBase.startsWith("/") ? store.stallDemoBase : null;
  const stall = (store.stall ?? null) as PublicStallInfo | null;
  const { sample } = preset;

  const list = sections as unknown as SectionRecord[];
  const byId = useMemo(() => new Map(list.map((s) => [String(s?.id ?? ""), s])), [list]);
  const sec = (id: string) => byId.get(id) ?? NO_SECTION;

  // A theme demo has no stall behind it; its store items are only test data.
  const items = useMemo(() => {
    if (!stall) return [];
    const names = new Map((props.categories ?? []).map((c) => [String(c.id), c.name]));
    const saleContext = stall && (stall.sales?.length ?? 0) > 0 ? { sales: stall.sales, asOf: stall.salesAsOf } : undefined;
    return (props.products ?? []).map((p) => {
      const item = toStallItem(p, names, saleContext, stall);
      const ref = preset.lookbook ? sampleItemRef(item, sample) : "";
      return ref ? { ...item, ref } : item;
    });
  }, [stall, props.products, props.categories, preset.lookbook, sample]);
  // A live stall with no items keeps the example look, but never example prices, names or links.
  const isLiveEmpty = isLiveEmptyStall({ stall, isPreview, itemCount: items.length });
  const isSample = showsExampleContent({ stall, isPreview, itemCount: items.length });

  const categoryTree = useMemo(() => {
    const sampleRows = (sample.items ?? []) as Array<{ category?: string }>;
    const rawPinnedCat = str(sample.pinnedCategory);
    const pinnedCat = rawPinnedCat.includes("/") ? rawPinnedCat.split("/").pop()!.trim() : rawPinnedCat;
    const flatNames = isSample
      ? [pinnedCat, ...sampleRows.map((r) => str(r.category))]
      : items.map((i) => i.category);
    return buildStallThemeCategoryTree({
      dbCategories: (props.categories ?? []) as StallCategoryRow[],
      flatNames,
      themeCode: preset.code,
      isSample,
    });
  }, [props.categories, items, isSample, sample.pinnedCategory, sample.items, preset.code]);

  /** The seller's own words win, then what they set in their stall, then the example while there are no items. */
  const pick = (value: unknown, example: string, fromStall = "") => {
    const own = str(value);
    if (own && own !== example.trim()) return own;
    return fromStall || (isSample ? example : "");
  };

  const storeName = str(store.name);
  const name =
    pick(sec("profile").stallName, sample.stallName, stall ? storeName : "") || storeName || sample.stallName;
  const location = pick(sec("profile").location, sample.location, stall?.location);
  const profileAvatar = str(sec("profile").avatarImage);
  const isLaFamous = preset.code === "la-famous-boutique";
  const ownLogo = resolveStallLogoUrl({
    profileAvatar,
    sampleAvatar: sample.avatarImage,
    storeLogoUrl: stall ? str(store.logo_url) : "",
    isSample: isSample || (!isLaFamous && Boolean(profileAvatar)),
  });
  const avatar =
    !isLaFamous && ownLogo === sample.avatarImage
      ? untouchedStallMark({ sampleAvatar: sample.avatarImage, name, isSample })
      : ownLogo;

  const previewHref = (view: string, id?: string) => {
    const params = new URLSearchParams(search?.toString() ?? "");
    for (const key of ["pf", "page", "item"]) params.delete(key);
    if (view) params.set("pf", view);
    if (id) params.set("item", id);
    const query = params.toString();
    return `${demoBase ?? `/theme-preview/${preset.code}`}${query ? `?${query}` : ""}`;
  };
  const itemHref = (item: StallItemData) =>
    isPreview ? previewHref("product", item.id) : buildLink(productPath({ id: item.id, handle: item.handle }));

  const view = isPreview ? search?.get("pf") || search?.get("page") || "" : "";
  const isShopRoute = Boolean(pathname?.match(/\/shop\/?$/i));
  const showShopPage = view === "shop" || (!isPreview && isShopRoute);
  const cartView = view === "cart" || view === "cart-empty";
  const startItems = useMemo(() => (view === "cart" ? sampleCartItems(preset) : []), [view, preset]);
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
    cartMascot: preset.cartMascot,
    headerNav: preset.headerNav,
    allInCart: preset.allInCart,
    exactPrices: preset.exactPrices,
    sidebarCategories: preset.sidebarCategories,
    categories: categoryTree,
    lookbook: preset.lookbook,
    itemRef: preset.lookbook ? (item) => sampleItemRef(item, sample) : undefined,
    postage:
      preset.lookbook || preset.allInCart
        ? {
            // A real stall only ever shows its own services; the example ones are for the theme demo.
            services: stall ? stall.shipping?.services ?? [] : sample.shippingServices ?? [],
            freeOverMinor: stall?.shipping?.freeOverMinor ?? null,
            ...postageChoice,
          }
        : undefined,
    sectionStyle: (id) => stallSectionBackground(sec(id), look) as React.CSSProperties | undefined,
    cart,
  };

  let page: React.ReactNode;
  if (showShopPage) {
    const shopItems: StallItemData[] = isSample
      ? (sample.items ?? []).map((m) => ({
          id: m.id,
          handle: m.id,
          title: m.title,
          category: m.category ?? "",
          pricePounds: m.price,
          wasPounds: null,
          postagePounds: sample.pinnedPostage,
          postageService: sample.pinnedPostageService,
          stock: m.sold ? 0 : 1,
          oneOfOne: false,
          acceptOffers: false,
          digital: false,
          pinned: false,
          sizes: [],
          colours: [],
          size: "",
          condition: "",
          facts: [],
          description: "",
          photos: m.image ? [m.image] : [],
        }))
      : items;
    const shopSec = sec("shop_page");
    const sectionType = "stall_shop" as const;
    switch (sectionType) {
      case "stall_shop":
        page = (
          <div className="pc-stall-main">
            <StallMasthead back />
            <main>
              <StallShopPage
                items={shopItems}
                categories={categoryTree}
                itemHref={itemHref}
                heading={str(shopSec.heading) || "Shop all"}
                initialCategory={search?.get("cat")?.trim() ?? ""}
                showSort={shopSec.showSort !== false}
                pageSize={typeof shopSec.pageSize === "number" && shopSec.pageSize > 0 ? shopSec.pageSize : 24}
              />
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
      ? sampleMoreItems(sample, sample.items).map((m) => ({ id: m.id, title: m.title, image: m.image, href: previewHref("product"), price: m.price, postage: m.postage, was: null, digital: false }))
      : items
          .filter((i) => i.id !== wanted?.id)
          .sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0))
          .slice(0, 3)
          .map((i) => ({ id: i.id, title: i.title, image: i.photos[0] ?? "", href: itemHref(i), price: i.pricePounds, postage: stallCardPostageMajor(i, context.postage ?? stall?.shipping), was: i.wasPounds, digital: i.digital, ...(i.sale ? { sale: i.sale } : {}), ...(i.priceFrom ? { from: true } : {}) }));
    page = <StallItemPage item={wanted ?? samplePinnedItem(preset)} moreItems={more} />;
  } else if (props.children) {
    // The live item page.
    page = props.children;
  } else {
    page = (
      <StallHome
        preset={preset}
        items={items}
        sec={sec}
        order={list.map((s) => String(s?.id ?? ""))}
        pick={pick}
        link={stall && subdomain ? `${subdomain}.pixeocommerce.com` : str(sec("share_stall").displayUrl) || sample.shareUrl}
        itemHref={itemHref}
        sampleHref={isPreview && !stall ? previewHref("product") : null}
      />
    );
  }

  return (
    <StallProvider value={context}>
      <div className="pc-stall-root" data-stall-theme={preset.code} style={look.vars as React.CSSProperties} {...look.attrs}>
        {look.pageBackground === "photo" ? (
          <div className="pc-stall-bg-photo" aria-hidden="true">
            <div className="pc-stall-bg-scrim" />
          </div>
        ) : null}
        {page}
        <StallCartDrawer />
      </div>
    </StallProvider>
  );
}

/** Builds the Layout component of one stall theme. See STALL_KIT.md. */
export function createStallThemeLayout(preset: StallThemePresetOptions) {
  return function StallThemeLayout(props: ThemeLayoutProps) {
    const themeDef = getThemeByCode(preset.code);
    const look = useMemo(
      () => (themeDef ? resolveStallLook(themeDef, (props.settings ?? {}) as Record<string, unknown>) : null),
      [themeDef, props.settings]
    );
    // The shared frame (announcement bar, page behind the stall) uses the same colours.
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
        <StallInner preset={preset} look={look} props={props} />
      </ThemeFrame>
    );
  };
}
