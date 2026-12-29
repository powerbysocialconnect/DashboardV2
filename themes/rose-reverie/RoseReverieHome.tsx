"use client";

import React, { useState } from "react";
import { isSamplePinned, withoutPinned, type StallItemData } from "@/lib/stalls/item";
import { stallCardPostageMajor } from "@/lib/stalls/shipping";
import {
  assignSampleSubcategories,
  buildStallThemeCategoryTree,
  resolveStallEmptyFilter,
  stallItemMatchesCategoryFilter,
} from "@/lib/stalls/categories";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence, stallHeadlinePrice } from "@/lib/stalls/pricing";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallSubcategoryStrip } from "@/components/themes/stall-kit/StallSubcategoryStrip";
import { StallContactSheet } from "@/components/themes/stall-kit/StallContactSheet";
import { StallPhoto } from "@/components/themes/stall-kit/StallParts";
import { StallQRCode, downloadStallQR } from "@/components/themes/stall-kit/StallQRCode";
import { StallReportSheet } from "@/components/themes/stall-kit/StallReportSheet";
import type { SectionRecord } from "@/components/themes/stall-kit/StallHome";
import type { StallThemePresetOptions } from "@/components/themes/stall-kit/StallThemeDefinition";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { NewsletterSection } from "@/components/themes/sections/newsletter";
import { RoseReverieHeader } from "./RoseReverieHeader";
import { resolveRoseChromeCopy } from "./copy";
import { siteWords } from "@/lib/stalls/siteWords";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const hasKey = (rec: SectionRecord, key: string) => Object.prototype.hasOwnProperty.call(rec, key);

interface HomeCard {
  key: string;
  title: string;
  category: string;
  categoryId?: string | null;
  price: number;
  postage: number;
  image: string;
  sold: boolean;
  href: string | null;
  badge?: string;
}

export interface RoseReverieHomeProps {
  preset: StallThemePresetOptions;
  items: StallItemData[];
  sec: (id: string) => SectionRecord;
  pick: (value: unknown, example: string, fromStall?: string) => string;
  link: string;
  itemHref: (item: StallItemData) => string;
  sampleHref: string | null;
}

function RosePriceBlock({
  price,
  postage,
  prefix = "Postage from",
}: {
  price: number;
  postage: number;
  prefix?: string;
}) {
  const { stall } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const bpEnabled = stall?.buyerProtection !== false;
  const headline = stallHeadlinePrice(price, currency, bpEnabled);
  const postageText = formatStallMoney(poundsToPence(postage), currency);

  return (
    <div className="rr-price-block">
      <strong className="rr-price-main">{headline.formattedAllIn}</strong>
      {bpEnabled ? <span className="rr-price-note">incl. Buyer Protection</span> : null}
      <span className="rr-price-note">
        {postage > 0 ? `${prefix} ${postageText}` : "Free postage"}
      </span>
      <span className="rr-price-note">Item price {headline.formattedItem}</span>
    </div>
  );
}

export function RoseReverieHome({
  preset,
  items,
  sec,
  pick,
  link,
  itemHref,
  sampleHref,
}: RoseReverieHomeProps) {
  const { stall, name, location, avatar, isPreview, isSample, isLiveEmpty = false, isDemo, hideBranding, reportLabel, sectionStyle, categories: ctxCategories, postage } = useStall();
  const say = siteWords(Boolean(stall?.storeCheckout));
  const { sample } = preset;

  const [activeCategory, setActiveCategory] = useState("All");
  const [expandedMainId, setExpandedMainId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [messaging, setMessaging] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [notice, setNotice] = useState<{ place: string; text: string } | null>(null);

  const address = `https://${link}`;
  const announcementSec = sec("announcement_bar");
  const announcementEnabled = announcementSec.enabled !== false;
  const profileSec = sec("profile");
  const heroEyebrow = hasKey(profileSec, "heroSubtitle")
    ? str(profileSec.heroSubtitle)
    : isSample
      ? sample.heroSubtitle
      : "Browse all items";
  const rawHeroTitle = hasKey(profileSec, "heroTitle")
    ? str(profileSec.heroTitle)
    : isSample
      ? sample.heroTitle
      : "The collection";
  const heroLines = rawHeroTitle.split(/\r?\n/).filter(Boolean);
  const heroFirst = heroLines[0] ?? "";
  const heroSecond = heroLines.slice(1).join(" ");
  const bannerImage = str(profileSec.bannerImage) || sample.bannerImage;
  const polaroidOne = hasKey(profileSec, "polaroidOneImage")
    ? str(profileSec.polaroidOneImage)
    : "/themes/rose-reverie/hero/campaign-print.webp";
  const polaroidTwo = hasKey(profileSec, "polaroidTwoImage")
    ? str(profileSec.polaroidTwoImage)
    : "/themes/rose-reverie/hero/accessory-print.webp";
  const ownBio = hasKey(profileSec, "bio") ? str(profileSec.bio) : isSample ? sample.bio : str(stall?.bio);
  // The bio from the stall's settings replaces the untouched sample line.
  const bio = (!isSample && ownBio === sample.bio && str(stall?.bio)) || ownBio;

  const catalogSec = sec("catalog");
  const catalogHeading = hasKey(catalogSec, "heading")
    ? str(catalogSec.heading)
    : isSample
      ? sample.catalogHeading
      : "All items";
  const ownRows = catalogSec.items;
  const sampleRows = (Array.isArray(ownRows) ? ownRows : sample.items) as Array<Record<string, unknown>>;
  // A live stall with no items keeps the demo photos, with neutral words and no price or link.
  const allCards: HomeCard[] = isLiveEmpty
    ? sampleRows.slice(0, 3).map((row, i) => ({
        key: `placeholder-${i}`,
        title: "Your item",
        category: "",
        price: 0,
        postage: 0,
        image: str(row.image),
        sold: false,
        href: null,
      }))
    : isSample
    ? sampleRows.map((row, i) => ({
        key: `${str(row.id) || "sample"}-${i}`,
        title: str(row.title) || "Sample item",
        category: str(row.category),
        price: Number(row.price) || 0,
        postage: Number(row.postage ?? sample.pinnedPostage),
        image: str(row.image),
        sold: row.sold === true,
        href: sampleHref,
        badge: str(row.condition) === "New in" ? "NEW IN" : undefined,
      }))
    : items.map((item) => ({
        key: item.id,
        title: item.title,
        category: item.category,
        categoryId: item.categoryId ?? null,
        price: item.pricePounds,
        postage: stallCardPostageMajor(item, postage ?? stall?.shipping),
        image: item.photos[0] ?? "",
        sold: item.stock <= 0,
        href: itemHref(item),
        badge: item.condition.toLowerCase() === "new in" ? "NEW IN" : undefined,
      }));

  const categories = [...new Set(allCards.map((c) => c.category).filter(Boolean))];
  const categoryTree = React.useMemo(
    () =>
      ctxCategories && ctxCategories.length > 0
        ? ctxCategories
        : buildStallThemeCategoryTree({ flatNames: categories, themeCode: preset.code, isSample }),
    [ctxCategories, categories, preset.code, isSample]
  );
  const { announcementText, sellerName, navCategories } = resolveRoseChromeCopy({
    announcementSec,
    profileSec,
    isSample,
    stallName: name,
    say,
    itemCategories: categories,
  });

  const expandedNode = React.useMemo(() => {
    if (expandedMainId) {
      return categoryTree.find((n) => n.id === expandedMainId && n.children.length > 0) ?? null;
    }
    const f = activeCategory.trim().toLowerCase();
    if (!f || f === "all") return null;
    return (
      categoryTree.find(
        (n) =>
          n.children.length > 0 &&
          (n.id.toLowerCase() === f ||
            n.name.toLowerCase() === f ||
            n.children.some((c) => c.id.toLowerCase() === f || c.name.toLowerCase() === f))
      ) ?? null
    );
  }, [expandedMainId, activeCategory, categoryTree]);

  const displayCards = React.useMemo(
    () => (isSample && !isLiveEmpty ? assignSampleSubcategories(allCards, categoryTree) : allCards),
    [isSample, isLiveEmpty, allCards, categoryTree]
  );
  const trimmedQuery = searchQuery.trim().toLowerCase();
  // The pinned item has its own card above, so "All" does not list it again. A search still finds it.
  const pinnedId =
    !isSample && !isLiveEmpty && sec("pinned_item").enabled !== false && activeCategory === "All" && !trimmedQuery
      ? items.find((i) => i.pinned)?.id
      : null;
  const listCards = withoutPinned(displayCards.map((c) => ({ ...c, id: c.key })), pinnedId);
  const shownCards = listCards.filter((c) => {
    const matchCat =
      activeCategory === "All" ||
      stallItemMatchesCategoryFilter(c, activeCategory, categoryTree);
    const matchSearch =
      !trimmedQuery ||
      c.title.toLowerCase().includes(trimmedQuery) ||
      c.category.toLowerCase().includes(trimmedQuery);
    return matchCat && matchSearch;
  });

  const pinnedSec = sec("pinned_item");
  const pinnedEnabled = pinnedSec.enabled !== false;
  const realPinned = items.find((i) => i.pinned) ?? null;
  const pinnedItem = isSample
    ? {
        title: pick(pinnedSec.title, sample.pinnedTitle),
        meta: str(pinnedSec.meta) || sample.pinnedMeta,
        price: Number(pinnedSec.price ?? sample.pinnedPrice),
        postage: Number(pinnedSec.postage ?? sample.pinnedPostage),
        image: str(pinnedSec.image) || sample.pinnedImage,
        secondaryImage:
          str(pinnedSec.secondaryImage) || "/themes/rose-reverie/editorial/staircase.webp",
        kicker: `Pinned by ${sellerName}`,
        href: sampleHref,
      }
    : realPinned
      ? {
          title: realPinned.title,
          meta: isSamplePinned(realPinned, sample)
            ? sample.pinnedMeta
            : [realPinned.size, realPinned.condition].filter(Boolean).join(" / "),
          price: realPinned.pricePounds,
          postage: stallCardPostageMajor(realPinned, postage ?? stall?.shipping),
          image: isSamplePinned(realPinned, sample) ? sample.pinnedImage : realPinned.photos[0] ?? "",
          secondaryImage:
            (isSamplePinned(realPinned, sample)
              ? str(pinnedSec.secondaryImage) || "/themes/rose-reverie/editorial/staircase.webp"
              : realPinned.photos[1]) ??
            str(pinnedSec.secondaryImage) ??
            "/themes/rose-reverie/editorial/staircase.webp",
          kicker: `Pinned by ${sellerName}`,
          href: itemHref(realPinned),
        }
      : isLiveEmpty
        ? {
            title: "Your item",
            meta: "",
            price: 0,
            postage: 0,
            image: str(pinnedSec.image) || sample.pinnedImage,
            secondaryImage: "",
            kicker: `Pinned by ${sellerName}`,
            href: null,
          }
        : null;

  const promoSec = sec("promo_banner");
  const promoEnabled = promoSec.enabled !== false;
  const promoEyebrow = hasKey(promoSec, "eyebrow")
    ? str(promoSec.eyebrow)
    : isSample
      ? "The dressing room"
      : "";
  const promoHeading = hasKey(promoSec, "heading")
    ? str(promoSec.heading)
    : isSample
      ? "A little more rose"
      : "Browse all items";
  const promoButton = hasKey(promoSec, "buttonLabel")
    ? str(promoSec.buttonLabel)
    : isSample
      ? "Explore items"
      : "Browse items";
  const promoImage =
    str(promoSec.image) || "/themes/rose-reverie/banners/dressing-room.webp";

  const shareSec = sec("share_stall");
  const shareEnabled = shareSec.enabled !== false;
  const shareHeading = say(
    "Share this stall",
    hasKey(shareSec, "heading") ? str(shareSec.heading) : undefined
    );
  const shareQr = isSample ? str(shareSec.qrImage) || sample.qrImage : undefined;

  async function copyLink(place: string) {
    if (isDemo) {
      setNotice({ place, text: DEMO_STALL_NOTE });
      return;
    }
    try {
      await navigator.clipboard.writeText(address);
      setNotice({ place, text: "Link copied." });
    } catch {
      setNotice({ place, text: `Copy this link: ${address}` });
    }
  }

  async function shareStall() {
    if (isDemo) {
      setNotice({ place: "profile", text: DEMO_STALL_NOTE });
      return;
    }
    if (typeof navigator.share !== "function") return copyLink("profile");
    try {
      await navigator.share({ title: name, url: address });
    } catch {
      // Share sheet cancelled.
    }
  }

  return (
    <div className="rr-page">
      <RoseReverieHeader
        announcementEnabled={announcementEnabled}
        announcementText={announcementText}
        categories={navCategories}
        categoryTree={categoryTree}
        activeCategory={activeCategory}
        onSelectCategory={setActiveCategory}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {/* ─── Hero ─────────────────────────────────────────────────────────── */}
      <section
        className="rr-hero"
        data-pc-section="profile"
        data-editor-section={isPreview ? "profile" : undefined}
      >
        <div className="rr-hero-copy">
          {heroEyebrow ? <span className="rr-eyebrow">{heroEyebrow}</span> : null}
          {heroFirst || heroSecond ? (
            <h1 className="rr-hero-title">
              {heroFirst ? <span className="rr-hero-line">{heroFirst}</span> : null}
              {heroSecond ? <em className="rr-hero-italic">{heroSecond}</em> : null}
            </h1>
          ) : null}
          <a href="#rr-catalog" className="rr-btn rr-btn-primary">
            {say("Browse the stall")}
          </a>
        </div>

        <div className="rr-hero-media">
          <img src={bannerImage} alt={`${name} campaign`} className="rr-hero-main-img" />
          {polaroidOne ? (
            <figure className="rr-polaroid rr-polaroid-one" aria-hidden="true">
              <img src={polaroidOne} alt="" />
            </figure>
          ) : null}
          {polaroidTwo ? (
            <figure className="rr-polaroid rr-polaroid-two" aria-hidden="true">
              <img src={polaroidTwo} alt="" />
            </figure>
          ) : null}
        </div>
      </section>

      {/* ─── Category Strip ───────────────────────────────────────────────── */}
      {navCategories.length > 0 ? (
        <div className="rr-category-strip" aria-label="Categories">
          {navCategories.map((cat, idx) => (
            <React.Fragment key={cat}>
              {idx > 0 ? <span className="rr-cat-sep" aria-hidden="true">/</span> : null}
              <button
                type="button"
                className="rr-cat-strip-btn"
                onClick={() => {
                  setActiveCategory(cat);
                  const el = document.getElementById("rr-catalog");
                  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              >
                {cat}
              </button>
            </React.Fragment>
          ))}
        </div>
      ) : null}

      {/* ─── Seller Strip ─────────────────────────────────────────────────── */}
      <section id="rr-seller" className="rr-seller-strip" style={sectionStyle("profile")}>
        <div className="rr-seller-left">
          <div className="rr-seller-avatar">
            {avatar ? (
              <img src={avatar} alt={sellerName} />
            ) : (
              <span>{sellerName.charAt(0).toUpperCase()}</span>
            )}
          </div>
          <div className="rr-seller-copy">
            <h2 className="rr-seller-name">{sellerName}</h2>
            <p className="rr-seller-meta">
              {location ? `${location} / ` : ""}
              {stall?.trader ? "Trader seller" : "Individual seller"}
            </p>
          </div>
          <p className="rr-seller-bio">{bio}</p>
        </div>

        <div className="rr-seller-actions">
          <a
            href={stall?.socials?.items[0]?.url || "#rr-seller"}
            target={stall?.socials?.items[0]?.url ? "_blank" : undefined}
            rel={stall?.socials?.items[0]?.url ? "noopener noreferrer" : undefined}
            className="rr-btn rr-btn-outline"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" />
            </svg>
            <span>Instagram</span>
          </a>
          <button
            type="button"
            className="rr-btn rr-btn-outline"
            onClick={() => (isDemo ? setNotice({ place: "profile", text: DEMO_STALL_NOTE }) : setMessaging(true))}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>Message</span>
          </button>
          <button type="button" className="rr-btn rr-btn-outline" onClick={shareStall}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="2.5" />
              <circle cx="6" cy="12" r="2.5" />
              <circle cx="18" cy="19" r="2.5" />
              <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
            </svg>
            <span>Share</span>
          </button>
        </div>
        {notice?.place === "profile" ? (
          <p className="rr-inline-notice" role="status">{notice.text}</p>
        ) : null}
      </section>

      {/* ─── Catalog Grid ─────────────────────────────────────────────────── */}
      <section
        id="rr-catalog"
        className="rr-section rr-catalog"
        data-pc-section="catalog"
        data-editor-section={isPreview ? "catalog" : undefined}
        style={sectionStyle("catalog")}
      >
        <div className="rr-section-head">
          <div>
            <span className="rr-eyebrow">Browse items</span>
            {catalogHeading ? <h2 className="rr-section-title">{catalogHeading}</h2> : null}
          </div>
          {categoryTree.length > 0 ? (
            <div className="rr-catalog-tabs" role="group" aria-label="Item categories">
              <button
                type="button"
                className={`rr-catalog-tab${activeCategory === "All" ? " is-active" : ""}`}
                aria-pressed={activeCategory === "All"}
                onClick={() => {
                  setActiveCategory("All");
                  setExpandedMainId(null);
                }}
              >
                All
              </button>
              {categoryTree.map((node) => {
                const hasKids = node.children.length > 0;
                const val = node.id.startsWith("sample-") || node.id.startsWith("flat-") ? node.name : node.id;
                const isMain =
                  activeCategory !== "All" &&
                  (activeCategory.toLowerCase() === node.id.toLowerCase() ||
                    activeCategory.toLowerCase() === node.name.toLowerCase());
                const childSelected = node.children.some(
                  (c) =>
                    activeCategory.toLowerCase() === c.id.toLowerCase() ||
                    activeCategory.toLowerCase() === c.name.toLowerCase()
                );
                const isExpanded = expandedNode?.id === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    className={`rr-catalog-tab${isMain || childSelected ? " is-active" : ""}${hasKids ? " has-subs" : ""}`}
                    aria-pressed={isMain || childSelected}
                    aria-expanded={hasKids ? isExpanded : undefined}
                    onClick={() => {
                      if (hasKids) {
                        setActiveCategory(val);
                        setExpandedMainId(isExpanded && isMain ? null : node.id);
                      } else {
                        setActiveCategory(val);
                        setExpandedMainId(null);
                      }
                    }}
                  >
                    <span>{node.name}</span>
                    {hasKids ? (
                      <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d={isExpanded ? "M3 7.5L6 4.5l3 3" : "M3 4.5l3 3 3-3"} />
                      </svg>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
          <StallSubcategoryStrip
            node={expandedNode}
            activeFilter={activeCategory}
            onSelect={(v) => {
              setActiveCategory(v);
              const parent = categoryTree.find(
                (n) =>
                  n.id === v ||
                  n.name.toLowerCase() === v.toLowerCase() ||
                  n.children.some((c) => c.id === v || c.name.toLowerCase() === v.toLowerCase())
              );
              setExpandedMainId(parent && parent.children.length > 0 ? parent.id : null);
            }}
          />
          {activeCategory !== "All" || trimmedQuery ? (
            <button
              type="button"
              className="rr-clear-filter"
              onClick={() => {
                setActiveCategory("All");
                setSearchQuery("");
              }}
            >
              Showing {activeCategory !== "All" ? activeCategory : `“${searchQuery}”`} · Show all
            </button>
          ) : null}
        </div>

        <div className="rr-grid">
          {shownCards.map((c) => {
            const inner = (
              <>
                <div className="rr-card-media">
                  <StallPhoto src={c.image} alt={c.title} />
                  {c.badge && !c.sold ? <span className="rr-badge-new">{c.badge}</span> : null}
                  {c.sold ? <span className="rr-badge-sold">Sold</span> : null}
                </div>
                <h3 className="rr-card-title">{c.title}</h3>
                {isLiveEmpty ? null : <RosePriceBlock price={c.price} postage={c.postage} />}
              </>
            );
            return c.href ? (
              <a key={c.key} href={c.href} className="rr-card">
                {inner}
              </a>
            ) : (
              <div key={c.key} className="rr-card">
                {inner}
              </div>
            );
          })}
        </div>
        {shownCards.length === 0 ? (
          (() => {
            const empty = resolveStallEmptyFilter(activeCategory, categoryTree);
            return (
              <div className="rr-empty" role="status" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                <p style={{ margin: 0 }}>
                  {trimmedQuery ? "No items match right now." : `No items in ${empty.label} yet.`}
                </p>
                {activeCategory !== "All" || trimmedQuery ? (
                  <button
                    type="button"
                    className="rr-clear-filter"
                    onClick={() => {
                      if (trimmedQuery) {
                        setSearchQuery("");
                      } else if (empty.resetValue) {
                        setActiveCategory(empty.resetValue);
                      } else {
                        setActiveCategory("All");
                        setExpandedMainId(null);
                      }
                    }}
                  >
                    {trimmedQuery ? "Clear search" : empty.resetLabel}
                  </button>
                ) : null}
              </div>
            );
          })()
        ) : null}
      </section>

      {/* ─── Pinned Item ──────────────────────────────────────────────────── */}
      {pinnedEnabled && pinnedItem ? (
        <section
          className="rr-pinned-wrap"
          data-pc-section="pinned_item"
          data-editor-section={isPreview ? "pinned_item" : undefined}
          style={sectionStyle("pinned_item")}
        >
          <div className="rr-pinned">
            <div className="rr-pinned-main-img">
              <StallPhoto src={pinnedItem.image} alt={pinnedItem.title} />
            </div>

            <div className="rr-pinned-copy">
              <span className="rr-eyebrow">{pinnedItem.kicker}</span>
              <h2 className="rr-pinned-title">{pinnedItem.title}</h2>
              {pinnedItem.meta ? <p className="rr-pinned-meta">{pinnedItem.meta}</p> : null}
              {isLiveEmpty ? null : <RosePriceBlock price={pinnedItem.price} postage={pinnedItem.postage} />}
              {pinnedItem.href ? (
                <a href={pinnedItem.href} className="rr-btn rr-btn-primary rr-pinned-cta">
                  View item
                </a>
              ) : null}
            </div>

            {pinnedItem.secondaryImage ? (
              <div className="rr-pinned-side-img rr-desktop-only">
                <StallPhoto src={pinnedItem.secondaryImage} alt="" />
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* ─── Promo Banner (1600×520 upload slot, on/off) ──────────────────── */}
      {(() => {
        if (!promoEnabled) return null;
        switch ("stall_promo_banner") {
          case "stall_promo_banner":
            return (
              <section
                className="rr-promo-wrap"
                data-pc-section="promo_banner"
                data-editor-section={isPreview ? "promo_banner" : undefined}
                style={sectionStyle("promo_banner")}
              >
                <div className="rr-promo">
                  <img src={promoImage} alt={promoHeading} className="rr-promo-bg" />
                  <div className="rr-promo-card">
                    {promoEyebrow ? <span className="rr-eyebrow">{promoEyebrow}</span> : null}
                    {promoHeading ? <h2 className="rr-promo-title">{promoHeading}</h2> : null}
                    {promoButton ? (
                      <a
                        href={(() => {
                          const raw = str(promoSec.buttonUrl);
                          return !raw || raw === "#catalog" ? "#rr-catalog" : raw;
                        })()}
                        className="rr-btn rr-btn-primary"
                      >
                        {promoButton}
                      </a>
                    ) : null}
                  </div>
                </div>
              </section>
            );
          default:
            return null;
        }
      })()}

      {/* ─── Newsletter sign-up (off until the owner switches it on) ──────── */}
      {sec("newsletter").enabled === true ? (
        <div className="rr-newsletter-wrap" data-pc-section="newsletter" data-editor-section="newsletter">
          <EditorSectionMarker sectionId="newsletter" isPreview={Boolean(isPreview)}>
            <NewsletterSection
              settings={{ ...sec("newsletter"), variant: "stall" }}
              isPreview={Boolean(isPreview)}
              className="rr-newsletter"
              buttonClassName="rr-btn rr-btn-primary"
              sectionStyle={sectionStyle("newsletter")}
            />
          </EditorSectionMarker>
        </div>
      ) : null}

      {/* ─── Share Block ──────────────────────────────────────────────────── */}
      {shareEnabled ? (
        <section
          className="rr-share"
          data-pc-section="share_stall"
          data-editor-section={isPreview ? "share_stall" : undefined}
          style={sectionStyle("share_stall")}
        >
          {shareHeading ? <h2 className="rr-share-title">{shareHeading}</h2> : null}
          <p className="rr-share-sub">
            {isSample ? `Send ${name} to someone dressing up.` : `Send ${name} to a friend.`}
          </p>
          <div className="rr-qr-box">
            <StallQRCode url={address} fallbackImageSrc={shareQr} alt={`QR code for ${name}`} />
          </div>
          <span className="rr-qr-caption">{isSample ? "Sample QR" : link}</span>
          <div className="rr-share-actions">
            <button type="button" className="rr-btn rr-btn-outline" onClick={() => copyLink("share")}>
              {say("Copy stall link")}
            </button>
            <button
              type="button"
              className="rr-btn rr-btn-outline"
              onClick={() => downloadStallQR(address, name.toLowerCase().replace(/\s+/g, "-"), shareQr)}
            >
              Download QR
            </button>
          </div>
          {notice?.place === "share" ? (
            <p className="rr-inline-notice" role="status">{notice.text}</p>
          ) : null}
          <button type="button" className="rr-report-link" onClick={() => setReportOpen(true)}>
            {reportLabel}
          </button>
        </section>
      ) : null}

      {/* ─── Footer ───────────────────────────────────────────────────────── */}
      <footer
        className="rr-footer"
        data-pc-section="footer"
        data-editor-section={isPreview ? "footer" : undefined}
        style={sectionStyle("footer")}
      >
        <span className="rr-footer-brand">{name}</span>
        <div className="rr-footer-right">
          <span>{say("A stall by")} {sellerName}</span>
          {!hideBranding ? (
            <span>
              Made with <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">PixeoCommerce</a>
            </span>
          ) : null}
        </div>
      </footer>

      <StallContactSheet mode={messaging ? "message" : null} onClose={() => setMessaging(false)} />
      <StallReportSheet open={reportOpen} onClose={() => setReportOpen(false)} title={reportLabel} />
    </div>
  );
}
