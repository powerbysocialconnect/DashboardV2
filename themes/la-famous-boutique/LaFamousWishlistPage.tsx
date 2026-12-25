"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallContactSheet } from "@/components/themes/stall-kit/StallContactSheet";
import type { SectionRecord } from "@/components/themes/stall-kit/StallHome";
import { PageViewSlot, ThemePageViewsProvider, type PageViewData, type ThemePageViews } from "@/components/themes/shared/pageViews";
import { useStoreLink, useStorefront } from "@/components/themes/shared/ThemeFrame";
import { productPath } from "@/lib/products/handle";
import type { StallCategoryNode } from "@/lib/stalls/categories";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { toStallItem, type StallItemData } from "@/lib/stalls/item";
import { formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { LFB_SAMPLE_PRODUCTS } from "./definition";
import { buildLfbWishlistHref, buildStallCategoryHref, buildStallShopHref, formatLfbCardPrice } from "./hypeAndLooks";
import { LaFamousCard, lfbCardFromItem, type LfbCardView } from "./LaFamousCard";
import { LaFamousFooter, LaFamousHeader } from "./LaFamousChrome";
import { LaFamousQuickShop, type LfbQuickShopItem } from "./LaFamousQuickShop";
import { LfbIcon } from "./icons";
import { lfbSectionAttrs } from "./sectionColours";
import { LFB_WISH_SAVED_EVENT, useLfbWishlist } from "./useLfbWishlist";

const BASE = "/themes/la-famous-boutique";
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const bool = (v: unknown, fallback = true) => (typeof v === "boolean" ? v : fallback);

/** The server cannot see this device's list, so the page waits for the browser before it says "empty". */
function useInBrowser() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

/** A saved item past the stall's newest 200 comes from the public product list, which has no variants in it. */
function cardFromProduct(row: Record<string, any>, href: string, stall: { freePostageRules?: boolean } | null) {
  const card = lfbCardFromItem(toStallItem(row, undefined, undefined, stall), href);
  if (typeof row.in_stock !== "boolean") return { card, full: true };
  return {
    card: {
      ...card,
      pricePounds: typeof row.price_min === "number" ? row.price_min : card.pricePounds,
      priceFrom: row.price_max > row.price_min,
      sold: !row.in_stock,
    },
    full: false,
  };
}

/** Saved items of a live stall. The shared /wishlist route looks them up and passes them in. */
function LiveWishlist({ products, ready, goneIds, failed }: PageViewData["wishlist"]) {
  const { stall } = useStall();
  const buildLink = useStoreLink();
  const { sections } = useStorefront();
  const list = sections as unknown as SectionRecord[];
  const words = list.find((s) => s?.id === "wishlist_page") ?? {};
  const sizeGuideText = str(list.find((s) => s?.id === "catalog")?.sizeGuideText);
  const rows = products.map((p) =>
    cardFromProduct(p, buildLink(productPath({ id: String(p.id), handle: p.handle })), stall)
  );
  return (
    <WishlistBody
      cards={rows.map((r) => r.card)}
      linkOnly={new Set(rows.filter((r) => !r.full).map((r) => r.card.id))}
      ready={ready}
      gone={goneIds}
      failed={failed}
      words={words}
      sizeGuideText={sizeGuideText}
    />
  );
}

const LIVE_VIEWS: ThemePageViews = { wishlist: LiveWishlist };

function WishlistBody({
  cards,
  linkOnly,
  ready,
  gone = [],
  failed = false,
  words,
  sizeGuideText,
}: {
  cards: LfbCardView[];
  linkOnly?: Set<string>;
  ready: boolean;
  /** Saved items the stall confirmed it no longer lists. */
  gone?: string[];
  /** Some saved items could not be looked up just now; they stay saved. */
  failed?: boolean;
  words: SectionRecord;
  sizeGuideText: string;
}) {
  const { homeHref, isPreview } = useStall();
  const wishlist = useLfbWishlist();
  const [quickItem, setQuickItem] = useState<LfbQuickShopItem | null>(null);
  const shopHref = buildStallShopHref(homeHref, isPreview);
  const continueLabel = str(words.continueLabel) || "CONTINUE SHOPPING";

  return (
    <div className="lfb-cart-in">
      <div className="lfb-cart-head">
        <h1>
          {str(words.heading) || "MY WISHLIST"}
          {ready && cards.length > 0 ? (
            <small>
              ({cards.length} {cards.length === 1 ? "item" : "items"})
            </small>
          ) : null}
        </h1>
        {cards.length > 0 ? (
          <a href={shopHref} className="lfb-lk">
            {continueLabel}
          </a>
        ) : null}
      </div>

      {gone.length > 0 ? (
        <p className="lfb-wish-gone" role="status">
          <span>
            {gone.length === 1
              ? "1 saved item can't be shown. The seller may have taken it down."
              : `${gone.length} saved items can't be shown. The seller may have taken them down.`}
          </span>
          <button type="button" onClick={() => gone.forEach((id) => wishlist.remove(id))}>
            {gone.length === 1 ? "Remove it" : "Remove them"}
          </button>
        </p>
      ) : null}

      {failed ? (
        <p className="lfb-wish-gone" role="status">
          <span>Some saved items couldn&apos;t load. They are still saved.</span>
          <button type="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </p>
      ) : null}

      {!ready ? (
        <div className="lfb-wish-wait" aria-busy="true" />
      ) : cards.length === 0 && failed ? null : cards.length === 0 ? (
        <div className="lfb-empty lfb-cart-empty">
          <LfbIcon name="heart" />
          <h2>{str(words.emptyHeading) || "Your Wishlist Is Empty."}</h2>
          <p>{str(words.emptyBody) || "Tap the heart on any item to save it here."}</p>
          <a href={shopHref} className="lfb-btn">
            {continueLabel}
          </a>
        </div>
      ) : (
        <div className="lfb-wish-grid">
          {cards.map((card) => (
            <LaFamousCard key={card.id} card={card} onQuickShop={linkOnly?.has(card.id) ? undefined : setQuickItem} />
          ))}
        </div>
      )}
      <LaFamousQuickShop item={quickItem} sizeGuideText={sizeGuideText} onClose={() => setQuickItem(null)} />
    </div>
  );
}

export interface LaFamousWishlistPageProps {
  items: StallItemData[];
  categories: StallCategoryNode[];
  sec: (id: string) => SectionRecord;
  itemHref: (item: StallItemData) => string;
  sampleHref: (id: string) => string;
  cartHref: string;
  /** The shared wishlist route's own page, which looks the saved items up. */
  children?: React.ReactNode;
}

export function LaFamousWishlistPage({
  items,
  categories,
  sec,
  itemHref,
  sampleHref,
  cartHref,
  children,
}: LaFamousWishlistPageProps) {
  const { stall, name, homeHref, isPreview, isSample, isDemo, sectionStyle } = useStall();
  const { ids } = useLfbWishlist();
  const inBrowser = useInBrowser();
  const currency = normalizeStallCurrency(stall?.currency);
  const [messaging, setMessaging] = useState(false);
  const [demoNotice, setDemoNotice] = useState("");

  const annSec = sec("announcement_bar");
  const hdrSec = sec("header");
  const profSec = sec("profile");
  const footerSec = sec("footer");
  const shareSec = sec("share_stall");

  const allCards: LfbCardView[] = useMemo(
    () =>
      isSample
        ? LFB_SAMPLE_PRODUCTS.map((p) => ({
            id: p.id,
            title: p.title,
            category: p.category,
            pricePounds: p.price,
            postagePounds: 3.95,
            image: p.image,
            colour: p.colours[0]?.name ?? "",
            sizes: p.sizes,
            soldOutSizes: p.soldOutSizes,
            href: sampleHref(p.id),
          }))
        : items.map((it) => lfbCardFromItem(it, itemHref(it))),
    [isSample, items, itemHref, sampleHref]
  );
  const local = isPreview || isSample;
  const savedHere = local
    ? [...ids].reverse().flatMap((id) => allCards.find((c) => c.id === id) ?? [])
    : [];

  return (
    <div id="top" className="lfb-cart-shell">
      <LaFamousHeader
        logoLight={str(hdrSec.logo) || `${BASE}/logo/lafamous-editorial-serif-light.svg`}
        announcementOn={annSec.enabled !== false}
        announcementText={str(annSec.text)}
        announcementLink={str(annSec.link) || str(annSec.linkUrl)}
        announcementBg={str(annSec.backgroundColor) || undefined}
        announcementTextColor={str(annSec.textColor) || undefined}
        tabLabel={str(hdrSec.tabLabel) || (isSample ? "WOMEN" : "")}
        searchPlaceholder={str(hdrSec.searchPlaceholder) || "Search dresses, sets and more"}
        categories={categories}
        activeCategory=""
        onSelectCategory={(cat) => {
          window.location.href = buildStallCategoryHref(homeHref, isPreview, cat);
        }}
        showPromoAd={bool(hdrSec.showPromoAd, true)}
        promoImageUrl={str(hdrSec.promoImageUrl) || `${BASE}/img/navigation/dresses-promo.jpg`}
        promoHeading={str(hdrSec.promoHeading) || "The Occasion Edit"}
        promoLabel={str(hdrSec.promoLabel) || "Shop Dresses"}
        promoLink={str(hdrSec.promoLink) || "#lfb-arrivals"}
        promoAlt={str(hdrSec.promoAlt) || "Champagne satin dress on a rose backdrop"}
        searchHits={(q) =>
          allCards
            .filter((c) => c.title.toLowerCase().includes(q.toLowerCase()))
            .map((c) => ({
              id: c.id,
              title: c.title,
              priceLabel: formatLfbCardPrice(c.pricePounds, c.priceFrom, (pounds) =>
                formatStallMoney(poundsToPence(pounds), currency)
              ),
              image: c.image,
              href: c.href,
            }))
        }
        homeHref={homeHref}
        cartHref={cartHref}
        stallName={name}
        profileSocials={profSec.socials}
        messageLabel={str(hdrSec.messageLabel) || "Message us"}
        onMessageSeller={() => (isDemo ? setDemoNotice(DEMO_STALL_NOTE) : setMessaging(true))}
      />

      <main
        className="lfb-main lfb-cart-page"
        data-pc-section="wishlist_page"
        data-editor-section={isPreview ? "wishlist_page" : undefined}
        {...lfbSectionAttrs(sectionStyle("wishlist_page"))}
      >
        {demoNotice ? <p className="lfb-item-note" role="status">{demoNotice}</p> : null}
        {local ? (
          <WishlistBody
            cards={savedHere}
            ready={inBrowser}
            words={sec("wishlist_page")}
            sizeGuideText={str(sec("catalog").sizeGuideText)}
          />
        ) : (
          <ThemePageViewsProvider value={LIVE_VIEWS}>
            {children ?? <PageViewSlot view="wishlist" data={{ products: [], ready: false }} />}
          </ThemePageViewsProvider>
        )}
      </main>

      <LaFamousFooter
        logoDark={str(hdrSec.logoDark) || `${BASE}/logo/lafamous-editorial-serif-dark.svg`}
        stallName={name}
        profileSocials={profSec.socials}
        showShare={bool(footerSec.showShare, shareSec.enabled !== false)}
        shareLabel={str(footerSec.shareLabel) || (str(shareSec.heading) || "Share this stall").replace("{name}", name)}
        shareCopyLabel={str(footerSec.shareCopyLabel) || str(shareSec.copyLabel) || "Copy link"}
        shareDownloadLabel={str(footerSec.shareDownloadLabel) || str(shareSec.downloadLabel) || "Download QR"}
      />
      <StallContactSheet mode={messaging ? "message" : null} onClose={() => setMessaging(false)} />
    </div>
  );
}

/** Says where a hearted item went, for a few seconds. */
export function LaFamousWishToast() {
  const { homeHref, isPreview } = useStall();
  const [shownAt, setShownAt] = useState(0);

  useEffect(() => {
    const show = () => setShownAt(Date.now());
    window.addEventListener(LFB_WISH_SAVED_EVENT, show);
    return () => window.removeEventListener(LFB_WISH_SAVED_EVENT, show);
  }, []);

  useEffect(() => {
    if (!shownAt) return;
    const timer = window.setTimeout(() => setShownAt(0), 5000);
    return () => window.clearTimeout(timer);
  }, [shownAt]);

  if (!shownAt) return null;
  return (
    <div className="lfb-added-toast" role="status" aria-live="polite">
      <span>Saved to wishlist</span>
      <a href={buildLfbWishlistHref(homeHref, isPreview)} className="lfb-added-view">
        View wishlist
      </a>
      <button type="button" className="lfb-added-x" aria-label="Dismiss" onClick={() => setShownAt(0)}>
        <LfbIcon name="close-x" />
      </button>
    </div>
  );
}
