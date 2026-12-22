"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import type { StallCategoryNode } from "@/lib/stalls/categories";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { stallItemFreePostage } from "@/lib/stalls/shipping";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallContactSheet } from "@/components/themes/stall-kit/StallContactSheet";
import { StallEmbed } from "@/components/themes/stall-kit/StallEmbed";
import { StallSaleBadge } from "@/components/themes/stall-kit/StallParts";
import { StallHeroTitle, type SectionRecord } from "@/components/themes/stall-kit/StallHome";
import {
  LFB_SAMPLE_COLLECTIONS,
  LFB_SAMPLE_LOOKS,
  LFB_SAMPLE_PRODUCTS,
} from "./definition";
import {
  buildStallCategoryHref,
  buildStallShopHref,
  formatLfbCardPrice,
  parseArrivalsCount,
  resolveArrivalsViewAllHref,
  resolveHypeCards,
  resolveLfbCardActionLabel,
  resolveLookAction,
  resolveNewArrivalCards,
  sortNewestFirst,
} from "./hypeAndLooks";
import { LaFamousFooter, LaFamousHeader, resolveLaFamousInstagramUrl } from "./LaFamousChrome";
import { LaFamousQuickShop, type LfbQuickShopItem } from "./LaFamousQuickShop";
import { LfbIcon } from "./icons";
import { stallPhotoSrcSet } from "@/lib/stalls/photoVariants";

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

interface CardView {
  id: string;
  handle?: string | null;
  title: string;
  category: string;
  categoryId?: string | null;
  pricePounds: number;
  priceFrom?: boolean;
  wasPounds?: number | null;
  postagePounds: number;
  freePostage?: boolean;
  image: string;
  colour: string;
  sizes: string[];
  sizeLabel?: string;
  soldOutSizes?: string[];
  sold?: boolean;
  oneOfOne?: boolean;
  digital?: boolean;
  sale?: StallItemData["sale"];
  stallItem?: StallItemData;
  pinned?: boolean;
  createdAt?: string;
  href: string;
}

export function LaFamousHome({ items, categories, sec, itemHref, sampleHref, cartHref }: LaFamousHomeProps) {
  const { stall, name, look, postage, isSample, isPreview, isDemo, homeHref } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const [wishlist, setWishlist] = useState<Set<string>>(() => new Set());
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
  const collSec = sec("collections_edit");
  const looksSec = sec("irl_looks");
  const pinnedSec = sec("pinned_item");
  const embedSec = sec("media_embed");
  const shareSec = sec("share_stall");
  const footerSec = sec("footer");

  const logoLight = str(hdrSec.logo) || `${BASE}/logo/lafamous-editorial-serif-light.svg`;
  const logoDark = str(hdrSec.logoDark) || `${BASE}/logo/lafamous-editorial-serif-dark.svg`;

  const allCards: CardView[] = useMemo(() => {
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
    return sortNewestFirst(items).map((it) => ({
      id: it.id,
      handle: it.handle,
      title: it.title,
      category: it.category,
      categoryId: it.categoryId ?? null,
      pricePounds: it.pricePounds,
      priceFrom: it.priceFrom,
      wasPounds: it.wasPounds,
      postagePounds: it.postagePounds,
      freePostage: it.freePostage,
      image: it.photos[0] ?? "",
      colour: it.colours[0] ?? "",
      sizes: it.sizes.length > 0 ? it.sizes : it.size ? [it.size] : [],
      sizeLabel: it.sizeLabel,
      soldOutSizes: it.stock <= 0 ? it.sizes : [],
      sold: it.stock <= 0,
      oneOfOne: it.oneOfOne,
      digital: it.digital,
      sale: it.sale,
      pinned: it.pinned,
      createdAt: it.createdAt,
      href: itemHref(it),
      stallItem: it,
    }));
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

  const toggleWish = (id: string) => {
    setWishlist((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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

  const renderCard = (card: CardView) => {
    const wished = wishlist.has(card.id);
    return (
      <article key={card.id} className="lfb-card">
        <div className="lfb-card-m">
          <a href={card.href}>
            <img
              src={card.image}
              srcSet={stallPhotoSrcSet(card.image)}
              sizes={stallPhotoSrcSet(card.image) ? "(max-width: 767px) 50vw, 25vw" : undefined}
              alt={card.title}
              width={600}
              height={800}
              loading="lazy"
              decoding="async"
            />
          </a>
          {card.sold ? (
            <span className="lfb-card-tag">SOLD</span>
          ) : card.oneOfOne ? (
            <span className="lfb-card-tag">1 OF 1</span>
          ) : card.digital ? (
            <span className="lfb-card-tag">DIGITAL</span>
          ) : null}
          <button
            type="button"
            className="lfb-card-w"
            aria-pressed={wished}
            aria-label={wished ? `Remove ${card.title} from saved` : `Save ${card.title}`}
            onClick={() => toggleWish(card.id)}
          >
            <LfbIcon name={wished ? "heart-full" : "heart"} />
          </button>
          {!card.sold ? (
            <button
              type="button"
              className="lfb-card-q"
              onClick={() => setQuickItem(card)}
            >
              {resolveLfbCardActionLabel(card)}
            </button>
          ) : null}
        </div>
        <a href={card.href} className="lfb-card-t">
          {card.title}
        </a>
        <p className="lfb-card-p">
          <StallSaleBadge sale={card.sale} />
          <span>{formatLfbCardPrice(card.pricePounds, card.priceFrom, formatPrice)}</span>
          {card.wasPounds && card.wasPounds > card.pricePounds ? (
            <s className="lfb-was-p">{formatPrice(card.wasPounds)}</s>
          ) : null}
        </p>
        {!card.sold && stallItemFreePostage(card, postage) ? <p className="lfb-free-post">Free postage</p> : null}
      </article>
    );
  };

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

        {/* 4–7. Locked-order sections dispatched by type */}
        {(["lfb_promo_banner", "lfb_hype_row", "lfb_collections_edit", "lfb_irl_looks"] as const).map((type) => {
          switch (type) {
            case "lfb_promo_banner":
              if (promoSec.enabled === false) return null;
              return (
                <section
                  key={type}
                  className="lfb-ban"
                  data-pc-section="promo_banner"
                  data-editor-section={isPreview ? "promo_banner" : undefined}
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
              if (hypeSec.enabled === false || hypeCards.length === 0) return null;
              return (
                <section
                  key={type}
                  id="lfb-hype"
                  className="lfb-sec lfb-hype"
                  data-pc-section="hype_row"
                  data-editor-section={isPreview ? "hype_row" : undefined}
                >
                  <div className="lfb-sec-h">
                    <h2>{str(hypeSec.heading) || "Shop the Hype"}</h2>
                  </div>
                  <div className="lfb-cards lfb-two">
                    {hypeCards.map(renderCard)}
                  </div>
                </section>
              );
            case "lfb_collections_edit":
              if (collSec.enabled === false) return null;
              return (
                <section
                  key={type}
                  className="lfb-sec lfb-coll"
                  data-pc-section="collections_edit"
                  data-editor-section={isPreview ? "collections_edit" : undefined}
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
            case "lfb_irl_looks":
              if (looksSec.enabled === false) return null;
              return (
                <section
                  key={type}
                  id="lfb-looks"
                  className="lfb-sec lfb-looks"
                  data-pc-section="irl_looks"
                  data-editor-section={isPreview ? "irl_looks" : undefined}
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
