"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import type { StallCategoryNode } from "@/lib/stalls/categories";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallContactSheet } from "@/components/themes/stall-kit/StallContactSheet";
import { StallEmbed } from "@/components/themes/stall-kit/StallEmbed";
import { StallHeroTitle, type SectionRecord } from "@/components/themes/stall-kit/StallHome";
import {
  LFB_SAMPLE_COLLECTIONS,
  LFB_SAMPLE_LOOKS,
  LFB_SAMPLE_PRODUCTS,
} from "./definition";
import {
  buildHype3ExcludeIds,
  buildStallCategoryHref,
  buildStallShopHref,
  formatLfbCardPrice,
  parseArrivalsCount,
  resolveArrivalsViewAllHref,
  resolveHypeCards,
  resolveLookAction,
  resolveNewArrivalCards,
  sortNewestFirst,
} from "./hypeAndLooks";
import { LaFamousFooter, LaFamousHeader, resolveLaFamousInstagramUrl } from "./LaFamousChrome";
import { LaFamousCard, lfbCardFromItem, type LfbCardView } from "./LaFamousCard";
import { LaFamousQuickShop, type LfbQuickShopItem } from "./LaFamousQuickShop";
import { LfbIcon } from "./icons";
import { lfbSectionAttrs } from "./sectionColours";

const BASE = "/themes/la-famous-boutique";
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const bool = (v: unknown, fallback = true) => (typeof v === "boolean" ? v : fallback);

export interface LaFamousHomeProps {
  items: StallItemData[];
  categories: StallCategoryNode[];
  sec: (id: string) => SectionRecord;
  itemHref: (item: StallItemData) => string;
  sampleHref: (id: string) => string;
  cartHref: string;
}

export function LaFamousHome({ items, categories, sec, itemHref, sampleHref, cartHref }: LaFamousHomeProps) {
  const { stall, name, look, postage, isSample, isPreview, isDemo, homeHref, sectionStyle } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const [quickItem, setQuickItem] = useState<LfbQuickShopItem | null>(null);
  const [messaging, setMessaging] = useState(false);
  const [demoNotice, setDemoNotice] = useState("");

  useEffect(() => {
    if (isPreview || typeof window === "undefined") return;
    const cat = new URLSearchParams(window.location.search).get("cat")?.trim() ?? "";
    if (cat) {
      window.location.replace(buildStallCategoryHref(homeHref, false, cat));
    }
  }, [homeHref, isPreview]);

  const annSec = sec("announcement_bar");
  const hdrSec = sec("header");
  const profSec = sec("profile");
  const catSec = sec("catalog");
  const promoSec = sec("promo_banner");
  const hypeSec = sec("hype_row");
  const hype2Sec = sec("hype_row_2");
  const hype3Sec = sec("hype_row_3");
  const collSec = sec("collections_edit");
  const looksSec = sec("irl_looks");
  const pinnedSec = sec("pinned_item");
  const embedSec = sec("media_embed");
  const shareSec = sec("share_stall");
  const footerSec = sec("footer");

  const logoLight = str(hdrSec.logo) || `${BASE}/logo/lafamous-editorial-serif-light.svg`;
  const logoDark = str(hdrSec.logoDark) || `${BASE}/logo/lafamous-editorial-serif-dark.svg`;

  const allCards: LfbCardView[] = useMemo(() => {
    if (isSample || items.length === 0) {
      return LFB_SAMPLE_PRODUCTS.map((p) => ({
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
      }));
    }
    return sortNewestFirst(items).map((it) => lfbCardFromItem(it, itemHref(it)));
  }, [isSample, items, itemHref, sampleHref]);

  const arrivalsCount = parseArrivalsCount(catSec.count);

  const arrivalsState = useMemo(
    () => resolveNewArrivalCards(allCards, catSec.productIds, arrivalsCount),
    [allCards, catSec.productIds, arrivalsCount]
  );
  const newArrivals = arrivalsState.cards;

  const hypeState = useMemo(
    () =>
      resolveHypeCards(allCards, hypeSec.productIds, hypeSec.photoOverrides, {
        isSample,
        max: 4,
      }),
    [allCards, hypeSec.productIds, hypeSec.photoOverrides, isSample]
  );
  const hypeCards = hypeState.cards;

  const hype2Cards = useMemo(
    () =>
      resolveHypeCards(allCards, hype2Sec.productIds, hype2Sec.photoOverrides, {
        isSample,
        max: 4,
      }).cards,
    [allCards, hype2Sec.productIds, hype2Sec.photoOverrides, isSample]
  );

  const hype3ExcludeIds = useMemo(
    () =>
      buildHype3ExcludeIds(
        hypeSec.enabled !== false,
        hypeCards,
        hype2Sec.enabled !== false,
        hype2Cards
      ),
    [hypeSec.enabled, hype2Sec.enabled, hypeCards, hype2Cards]
  );

  const hype3Cards = useMemo(
    () =>
      resolveHypeCards(allCards, hype3Sec.productIds, hype3Sec.photoOverrides, {
        isSample,
        max: 4,
        excludeIds: hype3ExcludeIds,
      }).cards,
    [allCards, hype3Sec.productIds, hype3Sec.photoOverrides, isSample, hype3ExcludeIds]
  );

  const collections = useMemo(() => [
    { label: str(collSec.tile1Label) || LFB_SAMPLE_COLLECTIONS[0].label, image: str(collSec.tile1Image) || LFB_SAMPLE_COLLECTIONS[0].image, link: str(collSec.tile1Link) || LFB_SAMPLE_COLLECTIONS[0].link },
    { label: str(collSec.tile2Label) || LFB_SAMPLE_COLLECTIONS[1].label, image: str(collSec.tile2Image) || LFB_SAMPLE_COLLECTIONS[1].image, link: str(collSec.tile2Link) || LFB_SAMPLE_COLLECTIONS[1].link },
    { label: str(collSec.tile3Label) || LFB_SAMPLE_COLLECTIONS[2].label, image: str(collSec.tile3Image) || LFB_SAMPLE_COLLECTIONS[2].image, link: str(collSec.tile3Link) || LFB_SAMPLE_COLLECTIONS[2].link },
    { label: str(collSec.tile4Label) || LFB_SAMPLE_COLLECTIONS[3].label, image: str(collSec.tile4Image) || LFB_SAMPLE_COLLECTIONS[3].image, link: str(collSec.tile4Link) || LFB_SAMPLE_COLLECTIONS[3].link },
  ], [collSec]);

  const looks = useMemo(() => [
    {
      image: str(looksSec.look1Image) || LFB_SAMPLE_LOOKS[0].image,
      alt: str(looksSec.look1Alt) || LFB_SAMPLE_LOOKS[0].alt,
      link: str(looksSec.look1Link),
      legacyProductId: str(looksSec.look1ProductId) || (isSample ? LFB_SAMPLE_LOOKS[0].productId : ""),
    },
    {
      image: str(looksSec.look2Image) || LFB_SAMPLE_LOOKS[1].image,
      alt: str(looksSec.look2Alt) || LFB_SAMPLE_LOOKS[1].alt,
      link: str(looksSec.look2Link),
      legacyProductId: str(looksSec.look2ProductId) || (isSample ? LFB_SAMPLE_LOOKS[1].productId : ""),
    },
    {
      image: str(looksSec.look3Image) || LFB_SAMPLE_LOOKS[2].image,
      alt: str(looksSec.look3Alt) || LFB_SAMPLE_LOOKS[2].alt,
      link: str(looksSec.look3Link),
      legacyProductId: str(looksSec.look3ProductId) || (isSample ? LFB_SAMPLE_LOOKS[2].productId : ""),
    },
    {
      image: str(looksSec.look4Image) || LFB_SAMPLE_LOOKS[3].image,
      alt: str(looksSec.look4Alt) || LFB_SAMPLE_LOOKS[3].alt,
      link: str(looksSec.look4Link),
      legacyProductId: str(looksSec.look4ProductId) || (isSample ? LFB_SAMPLE_LOOKS[3].productId : ""),
    },
  ], [looksSec, isSample]);

  const formatPrice = (pounds: number) => formatStallMoney(poundsToPence(pounds), currency);

  const searchHits = (query: string) => {
    const q = query.toLowerCase();
    return allCards
      .filter((c) => c.title.toLowerCase().includes(q) || c.category.toLowerCase().includes(q))
      .map((c) => ({
        id: c.id,
        title: c.title,
        priceLabel: formatLfbCardPrice(c.pricePounds, c.priceFrom, formatPrice),
        image: c.image,
        href: c.href,
      }));
  };

  const heroDesktop = str(profSec.bannerImage) || `${BASE}/img/hero/hero-desktop.jpg`;
  const heroPhone = str(profSec.heroPhoneImage) || `${BASE}/img/hero/hero-phone.jpg`;
  const heroEyebrow = str(profSec.heroEyebrow) || (isSample ? "NEW IN THIS WEEK" : "");
  const heroTitle = str(profSec.heroTitle) || (isSample ? "Night out ready" : name);
  const heroSubtitle = str(profSec.heroSubtitle) || (isSample ? "Bodycon minis, co-ords and going-out looks." : "");
  const heroCta = str(profSec.heroCta) || (isSample ? "Shop new in" : "Shop collection");
  const promoDesktop = str(promoSec.image) || `${BASE}/img/promo-banner/make-an-entrance-1440.webp`;
  const promoPhone = str(promoSec.phoneImage) || `${BASE}/img/promo-banner/make-an-entrance-390.webp`;
  const instaUrl = str(looksSec.instagramUrl) || resolveLaFamousInstagramUrl(stall, profSec.socials);
  const sizeGuideText = str(catSec.sizeGuideText);
  const shopHref = buildStallShopHref(homeHref, isPreview);
  const stripCat = str(profSec.stripCategory);
  const stripCatMatch =
    stripCat && stripCat !== "__all__" && stripCat !== "__custom__"
      ? (() => {
          const needle = stripCat.toLowerCase();
          for (const parent of categories) {
            if (
              parent.id.toLowerCase() === needle ||
              parent.slug.toLowerCase() === needle ||
              parent.name.toLowerCase() === needle
            ) {
              return parent;
            }
            const child = parent.children.find(
              (c) =>
                c.id.toLowerCase() === needle ||
                c.slug.toLowerCase() === needle ||
                c.name.toLowerCase() === needle
            );
            if (child) return child;
          }
          return null;
        })()
      : null;
  const stripLink =
    stripCat === "__custom__"
      ? str(profSec.stripCtaLink) || shopHref
      : stripCatMatch
      ? `${shopHref}${shopHref.includes("?") ? "&" : "?"}cat=${encodeURIComponent(
          stripCatMatch.id.startsWith("sample-") || stripCatMatch.id.startsWith("flat-")
            ? stripCatMatch.name
            : stripCatMatch.id
        )}`
      : shopHref;

  const renderCard = (card: LfbCardView) => (
    <LaFamousCard key={card.id} card={card} onQuickShop={setQuickItem} />
  );

  return (
    <div id="top">
      <LaFamousHeader
        logoLight={logoLight}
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
        searchHits={searchHits}
        homeHref={homeHref}
        cartHref={cartHref}
        stallName={name}
        profileSocials={profSec.socials}
        messageLabel={str(hdrSec.messageLabel) || "Message us"}
        onMessageSeller={() => (isDemo ? setDemoNotice(DEMO_STALL_NOTE) : setMessaging(true))}
      />

      <main className="lfb-main">
        {/* 1. Hero */}
        {profSec.enabled !== false ? (
          <section
            className="lfb-hero"
            data-pc-section="profile"
            data-editor-section={isPreview ? "profile" : undefined}
            {...lfbSectionAttrs(sectionStyle("profile"))}
          >
            <picture>
              <source media="(min-width: 900px)" srcSet={heroDesktop} />
              <img
                src={heroPhone}
                alt={str(profSec.heroAlt) || name}
                width={900}
                height={1200}
                loading="eager"
                decoding="sync"
                fetchPriority="high"
              />
            </picture>
            <div className="lfb-hero-in">
              {heroEyebrow ? <p className="lfb-hero-e">{heroEyebrow}</p> : null}
              <StallHeroTitle
                as="h1"
                heroSelector=".lfb-hero"
                text={heroTitle}
                fitKey={`${look.headingFont}|${JSON.stringify(look.vars)}`}
              />
              {heroSubtitle ? <p className="lfb-hero-s">{heroSubtitle}</p> : null}
              <a
                href={str(profSec.heroCtaLink) || "#lfb-arrivals"}
                className="lfb-btn lfb-btn-arrow lfb-hero-c"
              >
                <LfbIcon name="arrow-right" />
                <span>{heroCta}</span>
              </a>
              {demoNotice ? <p className="lfb-hero-note" role="status">{demoNotice}</p> : null}
            </div>
          </section>
        ) : null}

        {/* 2. Strip */}
        {bool(profSec.stripEnabled, true) ? (
          <div
            className="lfb-strip"
            data-pc-section="profile"
            data-editor-section={isPreview ? "profile" : undefined}
            {...lfbSectionAttrs(sectionStyle("profile"), "surface")}
          >
            <div>
              <p>{str(profSec.stripText) || "DRESS FOR THE OCCASION"}</p>
              <a
                href={stripLink}
                className="lfb-lk"
              >
                {str(profSec.stripCta) || "EXPLORE DRESSES"}
              </a>
            </div>
          </div>
        ) : null}

        {/* 3. New Arrivals */}
        {catSec.enabled !== false ? (
          <section
            id="lfb-arrivals"
            className="lfb-sec lfb-na"
            data-pc-section="catalog"
            data-editor-section={isPreview ? "catalog" : undefined}
            {...lfbSectionAttrs(sectionStyle("catalog"))}
          >
            <div className="lfb-sec-h">
              <h2>{str(catSec.heading) || "New Arrivals"}</h2>
              <a href={resolveArrivalsViewAllHref(catSec.linkUrl, shopHref)} className="lfb-lk">
                {str(catSec.linkLabel) || "VIEW ALL"}
              </a>
            </div>
            <div className="lfb-cards lfb-rail">
              {newArrivals.length > 0 ? (
                newArrivals.map(renderCard)
              ) : (
                <div role="status" style={{ padding: "12px 0", color: "var(--lfb-muted)" }}>
                  <p style={{ margin: 0 }}>No items yet.</p>
                </div>
              )}
            </div>
          </section>
        ) : null}

        {/* 4–8. Locked-order sections dispatched by type */}
        {(["lfb_promo_banner", "lfb_hype_row", "lfb_collections_edit", "lfb_hype_row_2", "lfb_hype_row_3", "lfb_irl_looks"] as const).map((type) => {
          const renderHypeRow = (
            sectionId: string,
            domId: string,
            sectionData: Record<string, unknown>,
            cards: LfbCardView[],
            fallbackHeading: string
          ) => {
            if (sectionData.enabled === false || cards.length === 0) return null;
            return (
              <section
                key={type}
                id={domId}
                className="lfb-sec lfb-hype"
                data-pc-section={sectionId}
                data-editor-section={isPreview ? sectionId : undefined}
                {...lfbSectionAttrs(sectionStyle(sectionId))}
              >
                <div className="lfb-sec-h">
                  <h2>{str(sectionData.heading) || fallbackHeading}</h2>
                </div>
                <div className="lfb-cards lfb-two">
                  {cards.map(renderCard)}
                </div>
              </section>
            );
          };
          switch (type) {
            case "lfb_promo_banner":
              if (promoSec.enabled === false) return null;
              return (
                <section
                  key={type}
                  className="lfb-ban"
                  data-pc-section="promo_banner"
                  data-editor-section={isPreview ? "promo_banner" : undefined}
                  {...lfbSectionAttrs(sectionStyle("promo_banner"))}
                >
                  <picture>
                    <source media="(min-width: 600px)" srcSet={promoDesktop} />
                    <img
                      src={promoPhone}
                      alt={str(promoSec.alt) || "Four models in black and charcoal playsuits on a grey studio backdrop"}
                    />
                  </picture>
                  <div className="lfb-ban-in">
                    <p className="lfb-ban-k">{str(promoSec.kicker) || "The going-out edit"}</p>
                    <h2>
                      <span>{str(promoSec.headline) || "MAKE AN"}</span>
                      <span className="lfb-ban-i">{str(promoSec.headlineItalic) || "ENTRANCE."}</span>
                    </h2>
                    <p className="lfb-ban-b">{str(promoSec.body) || "Statement fits for wherever the night goes."}</p>
                    <a href={str(promoSec.ctaLink) || "#lfb-hype"} className="lfb-btn lfb-btn-promo lfb-btn-arrow">
                      <LfbIcon name="arrow-right" />
                      <span>{str(promoSec.cta) || "Shop the edit"}</span>
                    </a>
                  </div>
                </section>
              );
            case "lfb_hype_row":
              return renderHypeRow("hype_row", "lfb-hype", hypeSec, hypeCards, "Shop the Hype");
            case "lfb_collections_edit":
              if (collSec.enabled === false) return null;
              return (
                <section
                  key={type}
                  className="lfb-sec lfb-coll"
                  data-pc-section="collections_edit"
                  data-editor-section={isPreview ? "collections_edit" : undefined}
                  {...lfbSectionAttrs(sectionStyle("collections_edit"))}
                >
                  <div className="lfb-sec-h">
                    <h2>{str(collSec.heading) || "The collection edit"}</h2>
                  </div>
                  <div className="lfb-tiles">
                    {collections.map((tile) => {
                      const tileHref = !isSample && categories.length === 0 ? shopHref : tile.link;
                      return (
                        <a
                          key={tile.label}
                          href={tileHref}
                          className="lfb-tile"
                        >
                          <img src={tile.image} alt={tile.label} loading="lazy" decoding="async" />
                          <span className="lfb-tile-l">
                            <span>{tile.label}</span>
                            <LfbIcon name="arrow-right" />
                          </span>
                        </a>
                      );
                    })}
                  </div>
                </section>
              );
            case "lfb_hype_row_2":
              return renderHypeRow("hype_row_2", "lfb-hype-2", hype2Sec, hype2Cards, "Shop the Hype");
            case "lfb_hype_row_3":
              return renderHypeRow("hype_row_3", "lfb-hype-3", hype3Sec, hype3Cards, "More to shop");
            case "lfb_irl_looks":
              if (looksSec.enabled === false) return null;
              return (
                <section
                  key={type}
                  id="lfb-looks"
                  className="lfb-sec lfb-looks"
                  data-pc-section="irl_looks"
                  data-editor-section={isPreview ? "irl_looks" : undefined}
                  {...lfbSectionAttrs(sectionStyle("irl_looks"))}
                >
                  <div className="lfb-sec-h">
                    <h2>{str(looksSec.heading) || "Spotted: IRL Looks You Love"}</h2>
                  </div>
                  <ul className="lfb-look-r">
                    {looks.map((look, idx) => {
                      const action = resolveLookAction(look.link, look.legacyProductId, allCards, {
                        isSample,
                      });
                      return (
                        <li key={`${look.image}-${idx}`}>
                          <img src={look.image} alt={look.alt} loading="lazy" decoding="async" />
                          {action.kind === "quick_shop" ? (
                            <button type="button" className="lfb-chip" onClick={() => setQuickItem(action.card)}>
                              <span className="lfb-plus" aria-hidden="true" />
                              <span>Shop the Look</span>
                            </button>
                          ) : action.kind === "href" ? (
                            <a href={action.href} className="lfb-chip">
                              <span className="lfb-plus" aria-hidden="true" />
                              <span>Shop the Look</span>
                            </a>
                          ) : isPreview ? (
                            <span className="lfb-chip" aria-hidden="true" style={{ opacity: 0.78, cursor: "default" }}>
                              <span>Choose a link</span>
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                  {instaUrl ? (
                    <div className="lfb-insta">
                      <a href={instaUrl} className="lfb-lk" target="_blank" rel="noopener noreferrer">
                        {str(looksSec.instagramLabel) || "Follow us on Instagram @lafamousboutique"}
                      </a>
                    </div>
                  ) : null}
                </section>
              );
          }
        })}

        {/* Pinned items (Plus 3 / Pro 10 pins on live stalls) */}
        {(() => {
          const pinnedCards = allCards.filter((c) => c.pinned).slice(0, Math.max(1, stall?.maxPinned ?? 1));
          if (pinnedSec.enabled === false || pinnedCards.length === 0) return null;
          return (
            <section
              className="lfb-sec lfb-pinned"
              data-pc-section="pinned_item"
              data-editor-section={isPreview ? "pinned_item" : undefined}
              {...lfbSectionAttrs(sectionStyle("pinned_item"))}
            >
              <div className="lfb-sec-h">
                <h2>{str(pinnedSec.kicker) || "Pinned"}</h2>
              </div>
              <div className="lfb-cards lfb-rail">
                {pinnedCards.map(renderCard)}
              </div>
            </section>
          );
        })()}

        {/* Embed section (when enabled with a URL) */}
        {embedSec.enabled !== false && str(embedSec.embedUrl) ? (
          <section
            className="lfb-sec lfb-embed"
            data-pc-section="media_embed"
            data-editor-section={isPreview ? "media_embed" : undefined}
            {...lfbSectionAttrs(sectionStyle("media_embed"))}
          >
            <StallEmbed
              embedUrl={str(embedSec.embedUrl)}
              accent="var(--lfb-ink)"
              sample={
                isSample
                  ? {
                      cover: str(embedSec.cover),
                      label: str(embedSec.providerLabel),
                      title: str(embedSec.title),
                      artist: str(embedSec.artist),
                    }
                  : null
              }
            />
          </section>
        ) : null}
      </main>

      <LaFamousFooter
        logoDark={logoDark}
        stallName={name}
        profileSocials={profSec.socials}
        showShare={bool(footerSec.showShare, shareSec.enabled !== false)}
        shareLabel={str(footerSec.shareLabel) || (str(shareSec.heading) || "Share this stall").replace("{name}", name)}
        shareCopyLabel={str(footerSec.shareCopyLabel) || str(shareSec.copyLabel) || "Copy link"}
        shareDownloadLabel={str(footerSec.shareDownloadLabel) || str(shareSec.downloadLabel) || "Download QR"}
      />

      <LaFamousQuickShop item={quickItem} sizeGuideText={sizeGuideText} onClose={() => setQuickItem(null)} />
      <StallContactSheet mode={messaging ? "message" : null} onClose={() => setMessaging(false)} />
    </div>
  );
}
