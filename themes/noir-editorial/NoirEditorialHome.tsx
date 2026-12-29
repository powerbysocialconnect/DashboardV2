"use client";

import React, { useState } from "react";
import { isSamplePinned, sampleRowIndex, withoutPinned, type StallItemData } from "@/lib/stalls/item";
import { stallInitials } from "@/lib/stalls/initialMark";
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
import { NoirEditorialHeader } from "./NoirEditorialHeader";
import { siteWords } from "@/lib/stalls/siteWords";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const hasKey = (rec: SectionRecord, key: string) => Object.prototype.hasOwnProperty.call(rec, key);

const DEMO_WATERMARK = "VA";

function colourDotClass(colour?: string): string {
  const key = (colour || "").trim().toLowerCase().replace(/[^a-z]+/g, "-");
  const known = new Set([
    "black", "onyx", "charcoal", "graphite", "grey", "gray", "silver",
    "pearl", "ivory", "white", "cream", "beige", "tan", "brown", "navy",
    "blue", "red", "green", "pink",
  ]);
  return known.has(key) ? ` is-colour-${key}` : "";
}

function renderItalicTail(title: string, italicPhrase?: string) {
  if (!italicPhrase || !title.includes(italicPhrase)) return title;
  const idx = title.indexOf(italicPhrase);
  return (
    <>
      {title.slice(0, idx)}
      <em>{italicPhrase}</em>
      {title.slice(idx + italicPhrase.length)}
    </>
  );
}

const sampleBadge = (condition: string) =>
  condition === "New in" ? "NEW IN" : condition === "Just dropped" ? "JUST DROPPED" : undefined;
const sampleColour = (row: number) => (row === 2 ? "Pearl" : row === 3 ? "Graphite" : "Black");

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
  colour?: string;
}

export interface NoirEditorialHomeProps {
  preset: StallThemePresetOptions;
  items: StallItemData[];
  sec: (id: string) => SectionRecord;
  pick: (value: unknown, example: string, fromStall?: string) => string;
  link: string;
  itemHref: (item: StallItemData) => string;
  sampleHref: string | null;
}

function NoirPriceBlock({ price, postage }: { price: number; postage: number }) {
  const { stall } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const bpEnabled = stall?.buyerProtection !== false;
  const headline = stallHeadlinePrice(price, currency, bpEnabled);
  return (
    <div className="ne-price-block">
      <strong className="ne-price-main">{headline.formattedAllIn}</strong>
      {bpEnabled ? <span className="ne-price-note">incl. Buyer Protection</span> : null}
      <span className="ne-price-note">
        {postage > 0 ? `+ ${formatStallMoney(poundsToPence(postage), currency)} postage` : "Free postage"}
      </span>
      <span className="ne-price-note">{headline.formattedItem} item price</span>
    </div>
  );
}

export function NoirEditorialHome({
  preset,
  items,
  sec,
  pick,
  link,
  itemHref,
  sampleHref,
}: NoirEditorialHomeProps) {
  const { stall, name, location, avatar, isPreview, isSample, isLiveEmpty = false, isDemo, hideBranding, reportLabel, sectionStyle, categories: ctxCategories, postage } = useStall();
  const say = siteWords(Boolean(stall?.storeCheckout));
  const { sample } = preset;

  const [activeCategory, setActiveCategory] = useState("All");
  const [expandedMainId, setExpandedMainId] = useState<string | null>(null);
  const [messaging, setMessaging] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [tickerPaused, setTickerPaused] = useState(false);
  const [notice, setNotice] = useState<{ place: string; text: string } | null>(null);
  const subcatWrapRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!expandedMainId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpandedMainId(null);
    };
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (target && subcatWrapRef.current && !subcatWrapRef.current.contains(target)) {
        setExpandedMainId(null);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [expandedMainId]);

  const address = `https://${link}`;
  const profileSec = sec("profile");
  const heroTitle = hasKey(profileSec, "heroTitle")
    ? str(profileSec.heroTitle)
    : isSample
      ? sample.heroTitle
      : "The collection";
  const heroLines = heroTitle.split(/\r?\n/).filter(Boolean);
  const heroFirst = heroLines[0] ?? "";
  const heroSecond = heroLines.slice(1).join(" ");
  const heroSub = hasKey(profileSec, "heroSubtitle")
    ? str(profileSec.heroSubtitle)
    : isSample
      ? sample.heroSubtitle
      : "Browse all items.";
  const heroScript = hasKey(profileSec, "heroScript")
    ? str(profileSec.heroScript)
    : isSample
      ? "The late edit"
      : "";
  // "VA" is the demo seller's own initials, so a real stall shows its own until the owner types some.
  const ownWatermark = hasKey(profileSec, "heroWatermark") ? str(profileSec.heroWatermark) : DEMO_WATERMARK;
  const heroWatermark = !isSample && ownWatermark === DEMO_WATERMARK ? stallInitials(name) : ownWatermark;
  const heroBtnLabel = hasKey(profileSec, "heroButtonLabel")
    ? str(profileSec.heroButtonLabel)
    : isSample
      ? "Browse items"
      : "Browse items";
  const heroBtnUrl = str(profileSec.heroButtonUrl) || "#ne-catalog";
  const bannerImage = str(profileSec.bannerImage) || sample.bannerImage;
  const ownBio = hasKey(profileSec, "bio") ? str(profileSec.bio) : sample.bio;
  const bio = !isSample && ownBio === sample.bio ? str(stall?.bio) || "Going-out fashion." : ownBio;

  const catalogSec = sec("catalog");
  const catalogHeading = hasKey(catalogSec, "heading")
    ? str(catalogSec.heading)
    : isSample
      ? sample.catalogHeading
      : "All items";
  const ownRows = catalogSec.items;
  const sampleRows = (Array.isArray(ownRows) ? ownRows : sample.items) as Array<Record<string, unknown>>;
  const realPinned = items.find((i) => i.pinned) ?? null;
  const liveTagMap = (() => {
    const map = new Map<string, string>();
    const now = Date.now();
    const fourteenDays = 14 * 24 * 60 * 60 * 1000;
    const dated = items
      .filter((i) => i.createdAt && Number.isFinite(Date.parse(i.createdAt)))
      .sort((a, b) => Date.parse(b.createdAt!) - Date.parse(a.createdAt!));
    const newestTwo = new Set(dated.slice(0, 2).map((i) => i.id));
    for (const item of items) {
      if (item.stock <= 0) map.set(item.id, "SOLD");
      else if (item.stock <= 2) map.set(item.id, "LIMITED");
      else if (newestTwo.has(item.id)) map.set(item.id, "JUST DROPPED");
      else if (item.createdAt && Number.isFinite(Date.parse(item.createdAt)) && now - Date.parse(item.createdAt) <= fourteenDays) {
        map.set(item.id, "NEW IN");
      }
    }
    return map;
  })();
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
        badge: sampleBadge(str(row.condition)),
        colour: sampleColour(i),
      }))
    : items.map((item) => {
        const row = sampleRowIndex(item, sample.items);
        return {
        key: item.id,
        title: item.title,
        category: item.category,
        categoryId: item.categoryId ?? null,
        price: item.pricePounds,
        postage: stallCardPostageMajor(item, postage ?? stall?.shipping),
        image: item.photos[0] ?? "",
        sold: item.stock <= 0,
        href: itemHref(item),
        badge: row >= 0 && item.stock > 0 ? sampleBadge(item.condition) : liveTagMap.get(item.id),
        colour: item.colours[0] ?? (row >= 0 ? sampleColour(row) : undefined),
        };
      });

  const categories = [...new Set(allCards.map((c) => c.category).filter(Boolean))];
  const categoryTree = React.useMemo(
    () =>
      ctxCategories && ctxCategories.length > 0
        ? ctxCategories
        : buildStallThemeCategoryTree({ flatNames: categories, themeCode: preset.code, isSample }),
    [ctxCategories, categories, preset.code, isSample]
  );
  const displayCards = React.useMemo(
    () => (isSample && !isLiveEmpty ? assignSampleSubcategories(allCards, categoryTree) : allCards),
    [isSample, isLiveEmpty, allCards, categoryTree]
  );
  const pinnedShown = !isSample && !isLiveEmpty && sec("pinned_item").enabled !== false;
  const shownCards =
    activeCategory === "All"
      ? pinnedShown
        ? withoutPinned(displayCards.map((c) => ({ ...c, id: c.key })), realPinned?.id)
        : displayCards
      : displayCards.filter((c) => stallItemMatchesCategoryFilter(c, activeCategory, categoryTree));
  const expandedNode = expandedMainId
    ? categoryTree.find((n) => n.id === expandedMainId && n.children.length > 0) ?? null
    : null;
  const valFor = (id: string, nodeName: string) =>
    id.startsWith("sample-") || id.startsWith("flat-") ? nodeName : id;
  const isNodeSelected = (id: string, nodeName: string) =>
    activeCategory !== "All" &&
    (activeCategory.toLowerCase() === id.toLowerCase() || activeCategory.toLowerCase() === nodeName.toLowerCase());

  const pinnedSec = sec("pinned_item");
  const pinnedEnabled = pinnedSec.enabled !== false;
  const pinnedLabel = hasKey(pinnedSec, "label") ? str(pinnedSec.label) : "Pinned item";
  const pinnedItem = isSample
    ? {
        title: pick(pinnedSec.title, sample.pinnedTitle),
        meta: str(pinnedSec.meta) || sample.pinnedMeta,
        price: Number(pinnedSec.price ?? sample.pinnedPrice),
        postage: Number(pinnedSec.postage ?? sample.pinnedPostage),
        image: str(pinnedSec.image) || sample.pinnedImage,
        href: sampleHref,
      }
    : realPinned
      ? {
          title: realPinned.title,
          meta: isSamplePinned(realPinned, sample)
            ? sample.pinnedMeta
            : [realPinned.size, realPinned.condition].filter(Boolean).join(" · "),
          price: realPinned.pricePounds,
          postage: stallCardPostageMajor(realPinned, postage ?? stall?.shipping),
          image: isSamplePinned(realPinned, sample) ? sample.pinnedImage : realPinned.photos[0] ?? "",
          href: itemHref(realPinned),
        }
      : isLiveEmpty
        ? {
            title: "Your item",
            meta: "",
            price: 0,
            postage: 0,
            image: str(pinnedSec.image) || sample.pinnedImage,
            href: null,
          }
        : null;

  const promoSec = sec("promo_banner");
  const promoEnabled = promoSec.enabled !== false;
  const promoScript = hasKey(promoSec, "scriptLine")
    ? str(promoSec.scriptLine)
    : isSample
      ? "Make it an evening"
      : "";
  const promoHeading = hasKey(promoSec, "heading")
    ? say("Browse the stall", str(promoSec.heading))
    : isSample
      ? "THE NIGHT IS YOURS."
      : say("Browse the stall");
  const promoButton = hasKey(promoSec, "buttonLabel")
    ? str(promoSec.buttonLabel)
    : isSample
      ? "Browse items"
      : "Browse items";
  const promoUrl = str(promoSec.buttonUrl) || "#ne-catalog";
  const promoImage = str(promoSec.image) || "/themes/noir-editorial/banner/evening-edit.png";

  const tickerSec = sec("ticker_strip");
  const tickerEnabled = tickerSec.enabled !== false;
  const tickerText = hasKey(tickerSec, "text")
    ? str(tickerSec.text)
    : isSample
      ? "New drops weekly"
      : "Browse all items";
  const tickerSpeed = Math.max(8, Number(tickerSec.speedSeconds) || 24);

  const shareSec = sec("share_stall");
  const shareEnabled = shareSec.enabled !== false;
  const shareHeading = say("Share this stall", hasKey(shareSec, "heading") ? str(shareSec.heading) : undefined);
  const shareQr = isSample ? str(shareSec.qrImage) || sample.qrImage : undefined;

  const headerSec = sec("header");
  const homeLabel = say("Stall", str(headerSec.homeLabel) || undefined);
  const itemsLabel = str(headerSec.itemsLabel) || "Items";
  const allLabel = str(headerSec.allLabel) || "All items";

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
      // cancelled
    }
  }

  // Each part keeps the demo's own sizes for as long as its content is still the demo's.
  const same = (a: string, b: string) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();
  const live = !isSample && !isLiveEmpty;
  const pinnedSample = live && isSamplePinned(realPinned, sample);
  const sampleClass = (on: boolean) => (live && on ? " is-sample" : "");

  return (
    <div className={`ne-page${isSample ? " is-sample" : ""}`}>
      <NoirEditorialHeader
        categories={categories}
        activeCategory={activeCategory}
        onSelectCategory={setActiveCategory}
        onShare={shareStall}
        homeLabel={homeLabel}
        itemsLabel={itemsLabel}
        allLabel={allLabel}
      />

      {/* ─── Hero Campaign Banner (1600×520 upload slot) ──────────────────── */}
      <section
        className={`ne-hero${bannerImage === sample.bannerImage ? " is-demo-photo" : ""}${sampleClass(same(heroTitle, sample.heroTitle))}`}
        data-pc-section="profile"
        data-editor-section={isPreview ? "profile" : undefined}
      >
        <img src={bannerImage} alt={`${name} campaign`} className="ne-hero-img" />
        {heroWatermark ? (
          <span className="ne-hero-watermark" aria-hidden="true">
            {heroWatermark}
          </span>
        ) : null}
        <div className="ne-hero-copy">
          <span className="ne-eyebrow">{name}</span>
          {heroFirst || heroSecond ? (
            <h1 className="ne-hero-title">
              {heroFirst ? <span className="ne-hero-line1">{heroFirst}</span> : null}
              {heroSecond ? <em className="ne-hero-line2">{heroSecond}</em> : null}
            </h1>
          ) : null}
          {heroScript ? <p className="ne-hero-script ne-mobile-script">{heroScript}</p> : null}
          {heroSub ? <p className="ne-hero-sub">{heroSub}</p> : null}
          {heroBtnLabel ? (
            <a href={heroBtnUrl} className="ne-btn ne-btn-outline ne-hero-cta">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
              <span>{heroBtnLabel}</span>
            </a>
          ) : null}
          {heroScript ? <p className="ne-hero-script ne-desktop-script">{heroScript}</p> : null}
        </div>
      </section>

      {/* ─── Seller Strip ─────────────────────────────────────────────────── */}
      <section className="ne-seller-strip" style={sectionStyle("profile")}>
        <div className="ne-seller-left">
          <div className="ne-seller-mark">
            {avatar ? <img src={avatar} alt={name} /> : <span>{name.charAt(0).toUpperCase()}</span>}
          </div>
          <div>
            <h2 className="ne-seller-name">{name}</h2>
            <p className="ne-seller-meta">
              {location ? `${location} · ` : ""}
              {stall?.trader ? "Trader seller" : "Individual seller"}
            </p>
          </div>
        </div>
        <p className="ne-seller-bio">{bio}</p>
        <div className="ne-seller-actions">
          <button
            type="button"
            className="ne-btn ne-btn-outline"
            onClick={() => (isDemo ? setNotice({ place: "profile", text: DEMO_STALL_NOTE }) : setMessaging(true))}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>Message</span>
          </button>
          <button type="button" className="ne-btn ne-btn-outline" onClick={shareStall}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="2.5" />
              <circle cx="6" cy="12" r="2.5" />
              <circle cx="18" cy="19" r="2.5" />
              <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
            </svg>
            <span>Share</span>
          </button>
        </div>
        {notice?.place === "profile" ? <p className="ne-inline-note" role="status">{notice.text}</p> : null}
      </section>

      {/* ─── Pinned Item ──────────────────────────────────────────────────── */}
      {pinnedEnabled && pinnedItem ? (
        <section
          className={`ne-pinned-wrap${sampleClass(pinnedSample)}`}
          data-pc-section="pinned_item"
          data-editor-section={isPreview ? "pinned_item" : undefined}
          style={sectionStyle("pinned_item")}
        >
          <div className="ne-pinned">
            <div className="ne-pinned-media">
              <StallPhoto src={pinnedItem.image} alt={pinnedItem.title} />
            </div>
            <div className="ne-pinned-copy">
              {pinnedLabel ? <span className="ne-eyebrow">{pinnedLabel}</span> : null}
              <h2 className="ne-pinned-title">
                {renderItalicTail(pinnedItem.title, isSample || pinnedSample ? "Zip Set" : undefined)}
              </h2>
              {pinnedItem.meta ? <p className="ne-pinned-meta">{pinnedItem.meta}</p> : null}
              {isLiveEmpty ? null : <NoirPriceBlock price={pinnedItem.price} postage={pinnedItem.postage} />}
              {pinnedItem.href ? (
                <a href={pinnedItem.href} className="ne-btn ne-btn-primary ne-pinned-cta">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                  <span>View item</span>
                </a>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* ─── New In Grid ──────────────────────────────────────────────────── */}
      <section
        id="ne-catalog"
        className="ne-catalog"
        data-pc-section="catalog"
        data-editor-section={isPreview ? "catalog" : undefined}
        style={sectionStyle("catalog")}
      >
        <div ref={subcatWrapRef} className="ne-catalog-head">
          <div className="ne-rule-title">
            <span className="ne-rule" />
            {catalogHeading ? <h2 className="ne-catalog-title">{catalogHeading}</h2> : null}
            <span className="ne-rule" />
          </div>
          <div className="ne-cat-links" role="tablist" aria-label="Filter items">
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === "All"}
              className={`ne-cat-link${activeCategory === "All" ? " is-active" : ""}`}
              onClick={() => {
                setActiveCategory("All");
                setExpandedMainId(null);
              }}
            >
              All items
            </button>
            {categoryTree.map((node) => {
              const hasKids = node.children.length > 0;
              const nodeActive = isNodeSelected(node.id, node.name) || node.children.some((s) => isNodeSelected(s.id, s.name));
              const isOpen = hasKids && expandedMainId === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  role="tab"
                  aria-selected={nodeActive}
                  aria-expanded={hasKids ? isOpen : undefined}
                  className={`ne-cat-link${nodeActive ? " is-active" : ""}`}
                  onClick={() => {
                    setActiveCategory(valFor(node.id, node.name));
                    setExpandedMainId(hasKids ? (isOpen ? null : node.id) : null);
                  }}
                >
                  {node.name}
                </button>
              );
            })}
          </div>
          <StallSubcategoryStrip node={expandedNode} activeFilter={activeCategory} onSelect={setActiveCategory} />
        </div>

        {shownCards.length > 0 ? (
          <div className={`ne-grid-wrap${sampleClass(items.length > 0 && items.every((i) => i.isDemo))}`}>
          <div className="ne-grid">
            {shownCards.map((c) => {
              const inner = (
                <>
                  <div className="ne-card-media">
                    <StallPhoto src={c.image} alt={c.title} />
                    {c.badge ? <span className={`ne-badge${c.sold ? " is-sold" : ""}`}>{c.badge}</span> : null}
                  </div>
                  <h3 className="ne-card-title">{c.title}</h3>
                  {isLiveEmpty ? null : <NoirPriceBlock price={c.price} postage={c.postage} />}
                  {c.colour ? (
                    <p className="ne-card-colour">
                      <span className={`ne-colour-dot${colourDotClass(c.colour)}`} aria-hidden="true" />
                      <span>{c.colour}</span>
                    </p>
                  ) : null}
                </>
              );
              return c.href ? (
                <a key={c.key} href={c.href} className="ne-card">
                  {inner}
                </a>
              ) : (
                <div key={c.key} className="ne-card">
                  {inner}
                </div>
              );
            })}
          </div>
          </div>
        ) : (
          (() => {
            const empty = resolveStallEmptyFilter(activeCategory, categoryTree);
            return (
              <div role="status" style={{ padding: "36px 16px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                <p className="ne-card-title" style={{ margin: 0, opacity: 0.78 }}>No items in {empty.label} yet.</p>
                {activeCategory !== "All" ? (
                  <button
                    type="button"
                    className="ne-cat-link"
                    style={{ textDecoration: "underline", textUnderlineOffset: 3 }}
                    onClick={() => {
                      if (empty.resetValue) {
                        setActiveCategory(empty.resetValue);
                      } else {
                        setActiveCategory("All");
                        setExpandedMainId(null);
                      }
                    }}
                  >
                    {empty.resetLabel}
                  </button>
                ) : null}
              </div>
            );
          })()
        )}
      </section>

      {/* ─── Second Campaign Banner (1600×520 upload slot) ────────────────── */}
      {(() => {
        if (!promoEnabled) return null;
        switch ("stall_promo_banner") {
          case "stall_promo_banner":
            return (
              <section
                className={`ne-promo${sampleClass(same(promoHeading, "THE NIGHT IS YOURS."))}`}
                data-pc-section="promo_banner"
                data-editor-section={isPreview ? "promo_banner" : undefined}
                style={sectionStyle("promo_banner")}
              >
                <img src={promoImage} alt={promoHeading} className="ne-promo-img" />
                <div className="ne-promo-copy">
                  {promoScript ? <p className="ne-promo-script">{promoScript}</p> : null}
                  {promoHeading ? (
                    <h2 className="ne-promo-title">
                      {promoHeading.trim().toUpperCase() === "THE NIGHT IS YOURS." ? (
                        <>
                          <span>THE NIGHT</span>
                          <em>IS YOURS.</em>
                        </>
                      ) : (
                        promoHeading
                      )}
                    </h2>
                  ) : null}
                  {promoButton ? (
                    <a href={promoUrl} className="ne-btn ne-btn-outline ne-promo-cta">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M5 12h14M13 6l6 6-6 6" />
                      </svg>
                      <span>{promoButton}</span>
                    </a>
                  ) : null}
                </div>
              </section>
            );
          default:
            return null;
        }
      })()}

      {/* ─── Ticker Strip (editable, pauseable, reduced-motion safe) ──────── */}
      {(() => {
        if (!tickerEnabled || !tickerText) return null;
        const estItemPx = Math.max(1, tickerText.length) * 8 + 48;
        const tickerCopies = Math.min(48, Math.max(8, Math.ceil(2600 / estItemPx)));
        const tickerLabel = tickerText.toUpperCase();
        switch ("stall_ticker_strip") {
          case "stall_ticker_strip":
            return (
              <button
                type="button"
                className={`ne-ticker${tickerPaused ? " is-paused" : ""}`}
                data-pc-section="ticker_strip"
                data-editor-section={isPreview ? "ticker_strip" : undefined}
                style={{ "--ne-ticker-speed": `${tickerSpeed}s` } as React.CSSProperties}
                onClick={() => setTickerPaused((v) => !v)}
                aria-pressed={tickerPaused}
                aria-label={tickerPaused ? `Resume scrolling banner: ${tickerText}` : `Pause scrolling banner: ${tickerText}`}
              >
                <span className="ne-ticker-track">
                  <span className="ne-ticker-group">
                    {Array.from({ length: tickerCopies }).map((_, i) => (
                      <span key={`a-${i}`} className="ne-ticker-item">
                        {tickerLabel}
                      </span>
                    ))}
                  </span>
                  <span className="ne-ticker-group" aria-hidden="true">
                    {Array.from({ length: tickerCopies }).map((_, i) => (
                      <span key={`b-${i}`} className="ne-ticker-item">
                        {tickerLabel}
                      </span>
                    ))}
                  </span>
                </span>
              </button>
            );
          default:
            return null;
        }
      })()}

      {/* ─── Newsletter sign-up (off until the owner switches it on) ──────── */}
      {sec("newsletter").enabled === true ? (
        <div className="ne-newsletter-wrap" data-pc-section="newsletter" data-editor-section="newsletter">
          <EditorSectionMarker sectionId="newsletter" isPreview={Boolean(isPreview)}>
            <NewsletterSection
              settings={{ ...sec("newsletter"), variant: "stall" }}
              isPreview={Boolean(isPreview)}
              className="ne-newsletter"
              buttonClassName="ne-btn ne-btn-primary"
              sectionStyle={sectionStyle("newsletter")}
            />
          </EditorSectionMarker>
        </div>
      ) : null}

      {/* ─── Share Block ──────────────────────────────────────────────────── */}
      {shareEnabled ? (
        <section
          className="ne-share"
          data-pc-section="share_stall"
          data-editor-section={isPreview ? "share_stall" : undefined}
          style={sectionStyle("share_stall")}
        >
          <div className="ne-share-left">
            <div className="ne-qr-box">
              <StallQRCode url={address} fallbackImageSrc={shareQr} alt={`QR code for ${name}`} />
            </div>
            <div>
              {shareHeading ? <h2 className="ne-share-title">{shareHeading}</h2> : null}
              <p className="ne-share-sub">Scan to open {name}.</p>
            </div>
          </div>
          <div className="ne-share-actions">
            <button
              type="button"
              className="ne-btn ne-btn-outline"
              onClick={() => downloadStallQR(address, name.toLowerCase().replace(/\s+/g, "-"), shareQr)}
            >
              Download QR
            </button>
            <button type="button" className="ne-btn ne-btn-outline" onClick={() => copyLink("share")}>
              Copy link
            </button>
          </div>
          {notice?.place === "share" ? <p className="ne-inline-note" role="status">{notice.text}</p> : null}
          <button type="button" className="ne-report-link" onClick={() => setReportOpen(true)}>
            {reportLabel}
          </button>
        </section>
      ) : null}

      <footer
        className="ne-footer"
        data-pc-section="footer"
        data-editor-section={isPreview ? "footer" : undefined}
        style={sectionStyle("footer")}
      >
        <span>{name}</span>
        {!hideBranding ? (
          <span>
            Made with{" "}
            <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
              PixeoCommerce
            </a>
          </span>
        ) : null}
      </footer>

      <StallContactSheet mode={messaging ? "message" : null} onClose={() => setMessaging(false)} />
      <StallReportSheet open={reportOpen} onClose={() => setReportOpen(false)} title={reportLabel} />
    </div>
  );
}
