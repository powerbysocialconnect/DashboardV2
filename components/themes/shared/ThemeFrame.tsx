"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getProductReviewSummaries } from "@/lib/reviews/getProductReviews";
import type { ReviewSummary } from "@/lib/reviews/types";
import { UIProvider } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { CartProvider } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { getThemeByCode } from "@/lib/themes/registry";
import { isWishlistEnabled } from "@/lib/wishlist/enabled";
import type { ProjectSummary } from "@/lib/portfolio/loadProjects";
import type { PostSummary } from "@/lib/blog/loadPosts";
import { hidesShopOverlays, isSiteModeStore } from "@/lib/themes/siteMode";
import { DEFAULT_UI_STRINGS, resolveUIStrings, type UIStrings } from "@/lib/themes/uiStrings";
import {
  resolveCartDrawerConfig,
  resolveProductPageConfig,
  resolveReviewsEnabled,
  type CartDrawerConfig,
  type ProductPageConfig,
} from "@/lib/themes/storefrontConfig";
import {
  applyLiveHonestCartConfig,
  applyLiveHonestProductPageConfig,
  applyLiveHonestWords,
} from "@/lib/themes/liveHonestWords";
import type { ThemeDefinition } from "@/lib/themes/types";
import { buildFontshareUrl, buildGoogleFontsUrl, resolveTokens, tokenStyle, type ResolvedTokens } from "./tokens";
import { CartDrawer } from "./CartDrawer";
import { SearchOverlay } from "./SearchOverlay";
import { NavSidebar, type NavPage } from "./NavSidebar";
import { EditorPreviewBridge } from "./EditorPreviewBridge";
import { EditorSectionMarker } from "./EditorSectionMarker";
import { AnnouncementBarSection } from "../sections/page_blocks/index";
import { useStorefrontShortUrls } from "@/components/storefront/StorefrontHostProvider";
import { formatStoreLink } from "@/lib/storefront/storeLink";
import { siteWords } from "@/lib/stalls/siteWords";
import { getThemeLane } from "@/lib/billing/plans";
import { ShopReportLink } from "@/components/storefront/ShopReport";
import "./editorial.css";

export type { NavPage };

export interface ThemeLayoutProps {
  themeCode?: string;
  store: any;
  products?: any[];
  categories?: any[];
  headerPages?: NavPage[];
  footerPages?: NavPage[];
  settings?: Record<string, unknown>;
  sections?: any[];
  sectionOverrides?: any[];
  isPreview?: boolean;
  isSiteMode?: boolean;
  /** Visible portfolio projects in the owner's order (website plans). */
  projects?: ProjectSummary[];
  /** Published blog posts, for a website theme's "Latest posts" section. */
  posts?: PostSummary[];
  children?: React.ReactNode;
}

export interface ThemeFrameProps extends ThemeLayoutProps {
  header?: React.ComponentType<any>;
  footer?: React.ComponentType<any>;
  /** Optional theme-owned bag drawer; replaces the shared CartDrawer when set. */
  cartDrawer?: React.ComponentType<any>;
  /** Optional theme-owned search panel; replaces the shared SearchOverlay when set. Only one is ever rendered. */
  searchPanel?: React.ComponentType<any>;
  home?: React.ReactNode;
  /** Words the owner typed for shared parts (bag, search); they win over the theme's own. */
  uiStringOverrides?: Partial<UIStrings>;
}

export interface StorefrontContextValue {
  store: any;
  products: any[];
  categories: any[];
  projects: ProjectSummary[];
  posts: PostSummary[];
  headerPages: NavPage[];
  footerPages: NavPage[];
  currency: string;
  subdomain: string;
  themeCode: string;
  themeDef?: ThemeDefinition | null;
  tokens: ResolvedTokens;
  settings: Record<string, unknown>;
  sections: any[];
  sectionOverrides: any[];
  uiStrings: UIStrings;
  cartDrawerConfig: CartDrawerConfig;
  productPageConfig: ProductPageConfig;
  reviewsEnabled: boolean;
  /** Published rating summaries keyed by product ID (empty when reviews are off or no reviews exist). */
  reviewSummaries: Record<string, ReviewSummary>;
  /** Theme supports the wishlist and the header's "Show wishlist" is on. */
  wishlistEnabled: boolean;
  isPreview?: boolean;
  isSiteMode?: boolean;
  showPlatformBadge?: boolean;
  /** Pro or Custom store whose owner turned on the checkout page: the bag goes to /checkout, not straight to Stripe. */
  checkoutPageActive?: boolean;
}

const NO_PROJECTS: ProjectSummary[] = [];
const NO_POSTS: PostSummary[] = [];

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

export function useStorefront(): StorefrontContextValue {
  const ctx = useContext(StorefrontContext);
  if (!ctx) {
    throw new Error("useStorefront must be used within a <ThemeFrame>");
  }
  return ctx;
}

export function useStorefrontOptional(): StorefrontContextValue | null {
  return useContext(StorefrontContext);
}

export function useStoreLink(): (path: string) => string {
  const ctx = useContext(StorefrontContext);
  const hostShortUrls = useStorefrontShortUrls();
  const subdomain = ctx?.subdomain || "";
  const shortUrls = hostShortUrls && !ctx?.isPreview;
  return useCallback(
    (path: string) => formatStoreLink(path, subdomain, shortUrls),
    [subdomain, shortUrls]
  );
}

export function useUIStrings(): UIStrings {
  const ctx = useContext(StorefrontContext);
  return ctx?.uiStrings ?? DEFAULT_UI_STRINGS;
}

export function ThemeFrame({
  themeCode = "core",
  store,
  products = [],
  categories = [],
  projects = NO_PROJECTS,
  posts = NO_POSTS,
  headerPages = [],
  footerPages = [],
  settings = {},
  sections = [],
  sectionOverrides = [],
  isPreview = false,
  isSiteMode: propSiteMode,
  header: HeaderComponent,
  footer: FooterComponent,
  cartDrawer: CartDrawerComponent,
  searchPanel: SearchPanelComponent,
  home,
  children,
  uiStringOverrides,
}: ThemeFrameProps) {
  const code = String(themeCode || "core").toLowerCase();
  const themeDef = useMemo(() => getThemeByCode(code), [code]);
  const tokens = useMemo(() => resolveTokens(settings, themeDef), [settings, themeDef]);
  const googleFontsUrl = useMemo(
    () => buildGoogleFontsUrl(tokens.headingFont, tokens.bodyFont, tokens.labelFont),
    [tokens.headingFont, tokens.bodyFont, tokens.labelFont]
  );
  const fontshareUrl = useMemo(
    () => buildFontshareUrl(tokens.headingFont, tokens.bodyFont, tokens.labelFont),
    [tokens.headingFont, tokens.bodyFont, tokens.labelFont]
  );

  useEffect(() => {
    if (!googleFontsUrl) return;
    let link = document.querySelector<HTMLLinkElement>('link[data-pc-fonts="true"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.setAttribute("data-pc-fonts", "true");
      document.head.appendChild(link);
    }
    if (link.href !== googleFontsUrl) {
      link.href = googleFontsUrl;
    }
  }, [googleFontsUrl]);
  const uiStrings = useMemo(
    () => resolveUIStrings({ ...themeDef?.uiStrings, ...uiStringOverrides }),
    [themeDef, uiStringOverrides]
  );
  const subdomain = store?.subdomain || "";
  // pc-allow: platform GBP currency fallback
  const currency = store?.currency || "GBP";
  const isSiteMode = propSiteMode ?? isSiteModeStore(store);
  const noShopOverlays = hidesShopOverlays(isSiteMode, themeDef, Boolean(isPreview));

  const honestProps = useMemo(
    () =>
      applyLiveHonestWords({
        themeCode: code,
        sections,
        settings,
        isPreview: Boolean(isPreview),
      }),
    [code, sections, settings, isPreview]
  );
  const liveSections = honestProps.sections;
  const liveSettings = honestProps.settings;

  const cartDrawerConfig = useMemo(
    () =>
      applyLiveHonestCartConfig(
        resolveCartDrawerConfig(themeDef, liveSettings, store, isPreview),
        Boolean(isPreview),
        code
      ),
    [themeDef, liveSettings, store, isPreview, code]
  );
  const productPageConfig = useMemo(
    () =>
      applyLiveHonestProductPageConfig(
        resolveProductPageConfig(themeDef, liveSettings),
        Boolean(isPreview),
        code
      ),
    [themeDef, liveSettings, isPreview, code]
  );
  const reviewsEnabled = useMemo(
    () => resolveReviewsEnabled(themeDef, liveSettings, store),
    [themeDef, liveSettings, store]
  );

  const [reviewSummaries, setReviewSummaries] = useState<Record<string, ReviewSummary>>({});
  const productIdsKey = useMemo(
    () =>
      products
        .map((p) => (p && typeof p.id === "string" ? p.id : ""))
        .filter(Boolean)
        .sort()
        .join(","),
    [products]
  );

  useEffect(() => {
    if (!reviewsEnabled || isPreview || !store?.id || !productIdsKey) {
      setReviewSummaries({});
      return;
    }
    let cancelled = false;
    getProductReviewSummaries({
      storeId: store.id,
      productIds: productIdsKey.split(","),
      enabled: true,
    }).then((map) => {
      if (!cancelled) setReviewSummaries(map);
    });
    return () => {
      cancelled = true;
    };
  }, [reviewsEnabled, isPreview, store?.id, productIdsKey]);

  const wishlistEnabled = useMemo(
    () => isWishlistEnabled(themeDef, liveSections, isSiteMode),
    [isSiteMode, themeDef, liveSections]
  );

  const value = useMemo<StorefrontContextValue>(
    () => ({
      store,
      products,
      categories,
      projects,
      posts,
      headerPages,
      footerPages,
      currency,
      subdomain,
      themeCode: code,
      themeDef,
      tokens,
      settings: liveSettings,
      sections: liveSections,
      sectionOverrides,
      uiStrings,
      cartDrawerConfig,
      productPageConfig,
      reviewsEnabled,
      reviewSummaries,
      wishlistEnabled,
      isPreview,
      isSiteMode,
      showPlatformBadge:
        typeof (settings as Record<string, unknown> | undefined)?.showPlatformBadge === "boolean"
          ? Boolean((settings as Record<string, unknown>).showPlatformBadge)
          : true,
      checkoutPageActive: (settings as Record<string, unknown> | undefined)?.checkoutPageActive === true,
    }),
    [
      store,
      products,
      categories,
      projects,
      posts,
      headerPages,
      footerPages,
      currency,
      subdomain,
      code,
      themeDef,
      tokens,
      liveSettings,
      liveSections,
      sectionOverrides,
      uiStrings,
      cartDrawerConfig,
      productPageConfig,
      reviewsEnabled,
      reviewSummaries,
      wishlistEnabled,
      isPreview,
      isSiteMode,
    ]
  );

  const cartSubdomain = isPreview && subdomain ? `preview_${subdomain}` : subdomain;

  const announcementBarSection = useMemo(
    () =>
      liveSections.find(
        (s) => s && (s.type === "announcement_bar" || s.id === "announcement_bar")
      ),
    [liveSections]
  );

  return (
    <StorefrontContext.Provider value={value}>
      <CartProvider subdomain={cartSubdomain} storeId={isPreview ? null : store?.id ?? null}>
        <UIProvider>
          <div
            data-pc-theme={themeDef?.code ?? code}
            data-pc-button={tokens.buttonStyle}
            data-pc-mode={tokens.colorMode}
            data-pc-type={themeDef?.typography === "editorial" ? "editorial" : undefined}
            style={tokenStyle(tokens)}
            className="pc-body min-h-screen flex flex-col overflow-x-clip bg-[var(--pc-bg)] text-[var(--pc-text)] selection:bg-[var(--pc-accent)] selection:text-[var(--pc-accent-text)]"
          >
            {googleFontsUrl ? <link rel="stylesheet" href={googleFontsUrl} precedence="default" /> : null}
            {fontshareUrl ? <link rel="stylesheet" href={fontshareUrl} precedence="default" /> : null}
            {!themeDef?.ownsAnnouncementBar && announcementBarSection && announcementBarSection.enabled !== false ? (
              <EditorSectionMarker
                sectionId={announcementBarSection.id || "announcement_bar"}
                label={typeof announcementBarSection.label === "string" ? announcementBarSection.label : undefined}
                isPreview={isPreview}
                section={announcementBarSection}
              >
                <AnnouncementBarSection
                  section={
                    // An upgraded stall says "store" in the theme's default line; typed words stay.
                    store?.stall?.storeCheckout &&
                    String(announcementBarSection.text ?? announcementBarSection.title ?? "").trim() === "Welcome to our stall"
                      ? { ...announcementBarSection, text: siteWords(true)("Welcome to our stall") }
                      : announcementBarSection
                  }
                />
              </EditorSectionMarker>
            ) : null}
            {HeaderComponent ? (
              <EditorSectionMarker sectionId="header" isPreview={isPreview}>
                <HeaderComponent />
              </EditorSectionMarker>
            ) : null}
            {!noShopOverlays &&
              cartDrawerConfig.cartType !== "page" &&
              (CartDrawerComponent ? <CartDrawerComponent /> : <CartDrawer />)}
            {!noShopOverlays && (SearchPanelComponent ? <SearchPanelComponent /> : <SearchOverlay />)}
            {!(themeDef?.websiteOnly && (isSiteMode || isPreview)) ? <NavSidebar /> : null}
            <main className="flex-1">{children ?? home ?? null}</main>
            {FooterComponent ? (
              <EditorSectionMarker sectionId="footer" isPreview={isPreview}>
                <FooterComponent />
              </EditorSectionMarker>
            ) : null}
            {/* Stall themes draw their own Report link in their footers. */}
            {!isPreview && getThemeLane(code, themeDef?.websiteOnly, themeDef?.stallOnly) !== "stall" ? <ShopReportLink /> : null}
            {isPreview ? <EditorPreviewBridge isPreview={true} themeDef={themeDef} /> : null}
          </div>
        </UIProvider>
      </CartProvider>
    </StorefrontContext.Provider>
  );
}
