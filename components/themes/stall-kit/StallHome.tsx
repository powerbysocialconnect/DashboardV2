"use client";

import type { StallSaleMark } from "@/lib/stalls/saleDisplay";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isSamplePinned, sampleRowIndex, type StallItemData } from "@/lib/stalls/item";
import { stallCardPostageMajor } from "@/lib/stalls/shipping";
import {
  assignSampleSubcategories,
  buildStallThemeCategoryTree,
  resolveStallEmptyFilter,
  stallItemMatchesCategoryFilter,
} from "@/lib/stalls/categories";
import { sanitizeHex } from "@/lib/stalls/social";
import { DEMO_STALL_NOTE, useStall } from "./StallContext";
import { StallContactSheet } from "./StallContactSheet";
import { StallEmbed } from "./StallEmbed";
import { StallArrowRight, StallIcon } from "./StallIcons";
import { StallAvatar, StallFooter, StallMasthead, StallPhoto, StallPrice } from "./StallParts";
import { StallQRCode, downloadStallQR } from "./StallQRCode";
import { NewsletterSection } from "@/components/themes/sections/newsletter";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import type { StallThemePresetOptions } from "./StallThemeDefinition";
import { SAMPLE_SOCIAL_SVGS } from "./sampleSocials";
import { siteWords } from "@/lib/stalls/siteWords";

export type SectionRecord = Record<string, unknown> & { id?: string; enabled?: boolean };

const BODY_ORDER = ["profile", "pinned_item", "media_embed", "catalog", "reviews", "newsletter", "share_stall"];

/** The sections a seller can move, by id, with the type that renders them. */
const SECTION_TYPES: Record<string, string> = {
  profile: "stall_profile",
  pinned_item: "stall_pinned_item",
  media_embed: "stall_media_embed",
  catalog: "stall_catalog",
  reviews: "stall_reviews",
  newsletter: "newsletter",
  share_stall: "stall_share",
};
const SAMPLE_ITEM_NOTE = "This is a sample item. Add your first item to replace it.";

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** A long name goes on two lines of about the same length. */
function balanceTitle(title: string): string {
  const words = title.split(/\s+/);
  if (title.includes("\n") || words.length < 2) return title;
  let best = title;
  let bestLength = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const longest = Math.max(lines[0].length, lines[1].length);
    if (longest < bestLength) {
      best = lines.join("\n");
      bestLength = longest;
    }
  }
  return best;
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The banner title. Every theme sets its own fixed title size, so a long
 * one-word name (e.g. "Lafamousboutique") cannot wrap and runs off the banner.
 * After layout this shrinks the title until its longest line fits inside its
 * text box and the banner, in every theme, at every width.
 */
export function StallHeroTitle({
  text,
  fitKey,
  as = "strong",
  heroSelector = ".pc-stall-hero",
}: {
  text: string;
  fitKey: string;
  as?: "strong" | "h1";
  heroSelector?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    const hero = el?.closest(heroSelector) as HTMLElement | null;
    if (!el || !box || !hero) return;
    const fit = () => {
      el.style.fontSize = "";
      el.style.overflowWrap = "";
      el.style.maxWidth = "";
      const boxStyle = getComputedStyle(box);
      const heroStyle = getComputedStyle(hero);
      const boxRect = box.getBoundingClientRect();
      const heroRect = hero.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const boxRight = boxRect.right - parseFloat(boxStyle.paddingRight || "0");
      const heroRight = heroRect.right - parseFloat(heroStyle.borderRightWidth || "0") - 12;
      // An absolute box sized to its text grows with the word, so the banner edge also limits it.
      const room = Math.min(boxRight > elRect.left ? boxRight : heroRight, heroRight) - elRect.left;
      const need = Math.max(el.scrollWidth, elRect.width);
      if (room > 0 && need > room) {
        const size = parseFloat(getComputedStyle(el).fontSize);
        const fitted = Math.floor((size * room * 0.98) / need);
        el.style.fontSize = `${Math.max(13, fitted)}px`;
        // Still too long at the smallest size: wrap onto a new line rather than cut it off.
        if (fitted < 13) {
          el.style.overflowWrap = "anywhere";
          el.style.maxWidth = `${Math.floor(room)}px`;
        }
      }
    };
    fit();
    // Only a new banner width needs a new fit; the height change our own fit causes does not.
    let lastWidth = hero.getBoundingClientRect().width;
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            const width = hero.getBoundingClientRect().width;
            if (width === lastWidth) return;
            lastWidth = width;
            fit();
          });
    observer?.observe(hero);
    let live = true;
    document.fonts?.ready.then(() => live && fit());
    return () => {
      live = false;
      observer?.disconnect();
    };
    // fitKey: a new font or title size from the editor (theme, look) fits again without a resize.
  }, [text, fitKey, heroSelector]);
  const Tag = as;
  return <Tag ref={ref as React.RefObject<never>}>{text}</Tag>;
}

export interface StallHomeProps {
  preset: StallThemePresetOptions;
  /** The seller's real items; empty on a fresh stall and in the theme demo. */
  items: StallItemData[];
  sec: (id: string) => SectionRecord;
  order: string[];
  pick: (value: unknown, example: string, fromStall?: string) => string;
  /** The stall's address without https. */
  link: string;
  itemHref: (item: StallItemData) => string;
  /** Where sample items lead in the theme demo; null on a seller's stall. */
  sampleHref: string | null;
}

interface CardItem {
  key: string;
  title: string;
  category: string;
  categoryId?: string | null;
  price: number;
  postage: number;
  digital: boolean;
  was: number | null;
  sale?: StallSaleMark;
  /** Variants cost different amounts: price is the lowest. */
  from?: boolean;
  image: string;
  sold: boolean;
  href: string | null;
  /** Lookbook layout only. */
  ref?: string;
  specs?: string;
  tag?: string;
  altImage?: string;
}

export function StallHome({ preset, items, sec, order, pick, link, itemHref, sampleHref }: StallHomeProps) {
  const { look, stall, name, location, isPreview, isSample, isLiveEmpty = false, isDemo, reportLabel, sectionStyle, lookbook, headerNav, sidebarCategories, categories: ctxCategories, homeHref, postage } = useStall();
  const say = siteWords(Boolean(stall?.storeCheckout));
  const shopHref = isPreview
    ? `${homeHref}${homeHref.includes("?") ? "&" : "?"}pf=shop`
    : `${homeHref.replace(/\/$/, "")}/shop`;
  const { sample } = preset;
  const icons = look.iconSet;
  const [category, setCategory] = useState("All");
  const [expandedMainId, setExpandedMainId] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const [notice, setNotice] = useState<{ place: string; text: string } | null>(null);
  const address = `https://${link}`;
  const navRef = React.useRef<HTMLDivElement | null>(null);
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

  React.useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNavOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setNavOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [navOpen]);

  const noticeAt = (place: string) =>
    notice?.place === place ? (
      <p className="pc-stall-notice" role="status">
        {notice.text}
      </p>
    ) : null;

  /** Section markers for the editor, plus the section's own background when it has one. */
  const shell = (id: string) => {
    const style = sectionStyle(id);
    return {
      "data-pc-section": id,
      "data-editor-section": isPreview ? id : undefined,
      "data-own-bg": style ? "true" : undefined,
      style,
    };
  };

  async function copyLink(place: string) {
    if (isDemo) return setNotice({ place, text: DEMO_STALL_NOTE });
    try {
      await navigator.clipboard.writeText(address);
      setNotice({ place, text: "Link copied." });
    } catch {
      setNotice({ place, text: `Copy this link: ${address}` });
    }
  }

  async function shareStall() {
    if (isDemo) return setNotice({ place: "profile", text: DEMO_STALL_NOTE });
    if (typeof navigator.share !== "function") return copyLink("profile");
    try {
      await navigator.share({ title: name, url: address });
    } catch {
      // The buyer closed the share sheet.
    }
  }

  const ownRows = sec("catalog").items;
  const sampleRows = (Array.isArray(ownRows) ? ownRows : sample.items) as Array<Record<string, unknown>>;
  const toCard = (item: StallItemData): CardItem => ({
    key: item.id,
    title: item.title,
    category: item.category,
    categoryId: item.categoryId ?? null,
    price: item.pricePounds,
    postage: stallCardPostageMajor(item, postage ?? stall?.shipping),
    digital: item.digital,
    was: item.wasPounds,
    ...(item.sale ? { sale: item.sale } : {}),
    ...(item.priceFrom ? { from: true } : {}),
    image: item.photos[0] ?? "",
    sold: item.stock <= 0,
    href: itemHref(item),
    ref: item.ref || item.category,
    tag: lookbook ? str(sampleRows[sampleRowIndex(item, sampleRows)]?.tag) : "",
    specs: [item.size, item.condition].filter(Boolean).join(" · "),
    altImage: item.photos[1],
  });

  const featuredPinnedId =
    !isSample &&
    !isLiveEmpty &&
    preset.code !== "la-famous-boutique" &&
    sec("pinned_item").enabled !== false &&
    (stall?.maxPinned ?? 0) > 0
      ? items.find((i) => i.pinned)?.id ?? null
      : null;

  // The lookbook demo also lists its pinned item in the catalogue, with its own two photos.
  const storeCards = () => {
    const listed = items.filter((i) => i.id !== featuredPinnedId).map(toCard);
    const pinned = lookbook ? items.find((i) => i.id === featuredPinnedId) : undefined;
    const at = pinned && isSamplePinned(pinned, sample) ? sampleRowIndex(pinned, sampleRows) : -1;
    if (pinned && at >= 0) {
      const row = sampleRows[at];
      listed.splice(at, 0, { ...toCard(pinned), image: str(row.image), altImage: str(row.altImage) });
    }
    return listed;
  };

  // A live stall with no items keeps the demo photos, with neutral words and no price, link or cart action.
  const cards: CardItem[] = isLiveEmpty
    ? sampleRows.slice(0, 3).map((row, i) => ({
        key: `placeholder-${i}`,
        title: "Your item",
        category: "",
        price: 0,
        postage: 0,
        digital: false,
        was: null,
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
        digital: false,
        was: null,
        image: str(row.image),
        sold: row.sold === true,
        href: sampleHref,
        ref: str(row.ref) || str(row.category),
        specs: [str(row.size), str(row.condition)].filter(Boolean).join(" · "),
        tag: str(row.tag),
        altImage: str(row.altImage),
      }))
    : storeCards();
  const categoryTree = React.useMemo(() => {
    if (ctxCategories && ctxCategories.length > 0) return ctxCategories;
    return buildStallThemeCategoryTree({
      flatNames: cards.map((c) => c.category),
      themeCode: preset.code,
      isSample,
    });
  }, [ctxCategories, cards, preset.code, isSample]);
  const displayCards = React.useMemo(
    () => (isSample && !isLiveEmpty ? assignSampleSubcategories(cards, categoryTree) : cards),
    [isSample, isLiveEmpty, cards, categoryTree]
  );
  const activeCategory = category || "All";
  const shown =
    activeCategory === "All"
      ? displayCards
      : displayCards.filter((c) => stallItemMatchesCategoryFilter(c, activeCategory, categoryTree));
  const isNodeSelected = (id: string, nodeName: string) =>
    activeCategory !== "All" &&
    (activeCategory.toLowerCase() === id.toLowerCase() || activeCategory.toLowerCase() === nodeName.toLowerCase());
  const selectVal = (id: string, nodeName: string) =>
    id.startsWith("sample-") || id.startsWith("flat-") ? nodeName : id;
  const openTabNode = expandedMainId
    ? categoryTree.find((n) => n.id === expandedMainId && n.children.length > 0) ?? null
    : null;

  const card = (c: CardItem) => {
    const inner = (
      <>
        <div className="pc-stall-item-pic">
          <StallPhoto src={c.image} alt={c.title} />
          {lookbook && c.altImage ? <StallPhoto className="pc-stall-alt-photo" src={c.altImage} alt="" /> : null}
          {lookbook && c.tag && !c.sold ? <span className="pc-stall-item-tag">{c.tag}</span> : null}
          {c.sold ? (
            <span className="pc-stall-sold">
              <StallIcon set={icons} name="sold" />
              <span>Sold</span>
            </span>
          ) : null}
          {isSample && stall ? <span className="pc-stall-sample">Sample</span> : null}
        </div>
        {lookbook && c.ref ? <p className="pc-stall-card-ref">{c.ref}</p> : null}
        <h3>{c.title}</h3>
        {lookbook && c.specs ? <p className="pc-stall-card-specs">{c.specs}</p> : null}
        {isLiveEmpty ? null : <StallPrice price={c.price} postage={c.postage} was={c.was} digital={c.digital} sale={c.sale} from={c.from} />}
      </>
    );
    return c.href ? (
      <a key={c.key} href={c.href} className="pc-stall-card">
        {inner}
      </a>
    ) : (
      <div key={c.key} className="pc-stall-card">
        {inner}
      </div>
    );
  };

  function renderSocials(s: SectionRecord) {
    const colours = (bg: string, fg: string) =>
      ({ ...(bg ? { "--social-bg": bg } : {}), ...(fg ? { "--social-fg": fg } : {}) }) as React.CSSProperties;
    if (stall?.socials?.items.length) {
      return (
        <div className="pc-stall-social" data-shape={stall.socials.shape}>
          {stall.socials.items.map((item, i) => (
            <a
              key={`${item.slug}-${i}`}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="pc-stall-social-link"
              style={colours(item.bg, item.fg)}
              aria-label={`${item.name} (opens in a new tab)`}
              dangerouslySetInnerHTML={{ __html: item.svg }}
            />
          ))}
        </div>
      );
    }
    const isLaFamous = preset.code === "la-famous-boutique";
    if (!isSample && isLaFamous) return null;
    const rows = (Array.isArray(s.socials) ? s.socials : sample.socials) as Array<Record<string, unknown>>;
    if (!rows.length) return null;
    return (
      <div className="pc-stall-social" data-shape={str(s.socialShape) || sample.socialShape}>
        {rows.map((row, i) => (
          <span
            key={`${str(row.slug)}-${i}`}
            className="pc-stall-social-link"
            aria-disabled={!isSample ? "true" : undefined}
            style={colours(sanitizeHex(str(row.bgColor), ""), sanitizeHex(str(row.fgColor), ""))}
            title={isSample ? `${str(row.label) || "Social"} (example)` : `${str(row.label) || "Social"} (add your link in Settings)`}
            dangerouslySetInnerHTML={{ __html: SAMPLE_SOCIAL_SVGS[str(row.slug)] ?? SAMPLE_SOCIAL_SVGS.website }}
          />
        ))}
      </div>
    );
  }

  function renderProfile() {
    const s = sec("profile");
    const { style, ...marks } = shell("profile");
    const isLaFamous = preset.code === "la-famous-boutique";
    const usesNameAsHero =
      isLaFamous ||
      preset.code === "bubblegum-pop" ||
      preset.code === "replay-rack" ||
      preset.code === "static-fm";
    // A line the owner emptied stays empty; the sample shows only when nothing was ever saved.
    const ownOr = (key: string, example: unknown) => (typeof s[key] === "string" ? str(s[key]) : str(example));
    const heroTitle = balanceTitle(
      usesNameAsHero
        ? pick(s.heroTitle, sample.heroTitle, stall ? name : "")
        : ownOr("heroTitle", sample.heroTitle)
    );
    const subtitle = isLaFamous
      ? pick(s.heroSubtitle, sample.heroSubtitle)
      : ownOr("heroSubtitle", sample.heroSubtitle);
    const heroSubline = isLaFamous
      ? str(s.heroSubline) || (isSample ? str(sample.heroSubline) : "")
      : ownOr("heroSubline", sample.heroSubline);
    const heroCtaLabel = isLaFamous
      ? str(s.heroCtaLabel) || (isSample ? str(sample.heroCtaLabel) : "")
      : ownOr("heroCtaLabel", sample.heroCtaLabel);
    const bio = isLaFamous
      ? pick(s.bio, sample.bio, stall?.bio)
      : str(stall?.bio) || ownOr("bio", sample.bio);
    const longest = Math.max(1, ...heroTitle.split("\n").map((l) => l.length));
    const heroFitKey = `${look.headingFont}|${JSON.stringify(look.vars)}`;
    const open = stall?.open !== false && s.isOpen !== false;
    const contact = stall?.trader ? stall.contact : null;
    const banner = str(s.bannerImage);
    // The brand part of the sample line follows the stall's own name.
    const heroKicker =
      stall && str(s.heroKicker) === sample.heroKicker
        ? str(s.heroKicker).replace(sample.stallName, name)
        : str(s.heroKicker);
    const heroVars = {
      "--hero-fit": Math.min(1, 7 / longest),
      ...(str(s.bannerFocus) ? { "--stall-hero-focus": str(s.bannerFocus) } : {}),
    } as React.CSSProperties;
    return (
      <div key="profile" data-pc-section="profile" data-editor-section={marks["data-editor-section"]}>
        <header className="pc-stall-hero" style={heroVars}>
          {banner ? <img src={banner} alt="" /> : null}
          {heroTitle || subtitle || heroSubline || heroCtaLabel ? (
            <div className="pc-stall-hero-type">
              {lookbook && heroKicker ? <span className="pc-stall-hero-kicker">{heroKicker}</span> : null}
              {heroTitle ? <StallHeroTitle text={heroTitle} fitKey={heroFitKey} /> : null}
              {subtitle ? <small>{subtitle}</small> : null}
              {heroSubline ? <p className="pc-stall-hero-subline">{heroSubline}</p> : null}
              {heroCtaLabel ? (
                <a
                  href="#catalog"
                  className="pc-stall-btn is-primary pc-stall-hero-cta"
                  onClick={(e) => {
                    e.preventDefault();
                    const el = document.querySelector('[data-pc-section="catalog"]');
                    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                >
                  {heroCtaLabel}
                </a>
              ) : null}
            </div>
          ) : null}
          {lookbook && str(s.heroCaption) ? <p className="pc-stall-hero-caption">{str(s.heroCaption)}</p> : null}
        </header>
        <section className="pc-stall-profile" data-own-bg={marks["data-own-bg"]} style={style}>
          <div className="pc-stall-avatar">
            <StallAvatar className="" />
          </div>
          <div className="pc-stall-profile-main">
            <div className="pc-stall-title-row">
              <h1>{name}</h1>
              <span className="pc-stall-status" data-open={String(open)}>
                {open ? "Open" : "Closed"}
              </span>
              {stall || isSample ? (
                <span className="pc-stall-trader-badge">
                  {stall?.trader ? "Business seller" : "Private seller"}
                </span>
              ) : null}
            </div>
            {location ? (
              <p className="pc-stall-meta">
                <StallIcon set={icons} name="location" />
                <span>{location}</span>
              </p>
            ) : null}
            {bio ? <p className="pc-stall-bio">{bio}</p> : null}
            {contact ? (
              <p className="pc-stall-trader-contact">
                {[contact.businessName, contact.address, contact.email, contact.phone].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            {renderSocials(s)}
          </div>
          <div className="pc-stall-actions">
            <button
              type="button"
              className="pc-stall-btn is-primary"
              onClick={() => (isDemo ? setNotice({ place: "profile", text: DEMO_STALL_NOTE }) : setMessaging(true))}
            >
              <StallIcon set={icons} name="message" />
              <span>{str(s.messageButtonLabel) || "Message seller"}</span>
            </button>
            <button type="button" className="pc-stall-btn" onClick={shareStall}>
              <StallIcon set={icons} name="share" />
              <span>{str(s.shareButtonLabel) || "Share"}</span>
            </button>
            {noticeAt("profile")}
          </div>
          <StallContactSheet mode={messaging ? "message" : null} onClose={() => setMessaging(false)} />
        </section>
        {sidebarCategories ? (
          <nav className="pc-stall-side-cats" aria-label="Categories">
            <p className="pc-stall-side-cats-title">Categories</p>
            <button
              type="button"
              className={activeCategory === "All" ? "pc-stall-side-cat is-active" : "pc-stall-side-cat"}
              onClick={() => {
                setCategory("All");
                setExpandedMainId(null);
                const el = document.querySelector('[data-pc-section="catalog"]');
                if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              <span>All pairs</span>
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </button>
            {categoryTree.map((node) => {
              const hasKids = node.children.length > 0;
              const childSelected = node.children.some((sub) => isNodeSelected(sub.id, sub.name));
              const active = isNodeSelected(node.id, node.name) || childSelected;
              const expanded = hasKids && (expandedMainId === node.id || active);
              return (
                <div key={node.id} className="pc-stall-side-group">
                  <button
                    type="button"
                    aria-expanded={hasKids ? expanded : undefined}
                    className={active ? "pc-stall-side-cat is-active" : "pc-stall-side-cat"}
                    onClick={() => {
                      if (hasKids) setExpandedMainId((prev) => (prev === node.id ? null : node.id));
                      setCategory(selectVal(node.id, node.name));
                      const el = document.querySelector('[data-pc-section="catalog"]');
                      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  >
                    <span>{node.name}</span>
                    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {hasKids ? (
                        <path d={expanded ? "M4 10l4-4 4 4" : "M4 6l4 4 4-4"} />
                      ) : (
                        <path d="M3 8h10M9 4l4 4-4 4" />
                      )}
                    </svg>
                  </button>
                  {expanded ? (
                    <div className="pc-stall-side-subs">
                      <button
                        type="button"
                        className={isNodeSelected(node.id, node.name) ? "pc-stall-side-sub is-active" : "pc-stall-side-sub"}
                        onClick={() => {
                          setCategory(selectVal(node.id, node.name));
                          const el = document.querySelector('[data-pc-section="catalog"]');
                          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                      >
                        All {node.name}
                      </button>
                      {node.children.map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          className={isNodeSelected(sub.id, sub.name) ? "pc-stall-side-sub is-active" : "pc-stall-side-sub"}
                          onClick={() => {
                            setCategory(selectVal(sub.id, sub.name));
                            const el = document.querySelector('[data-pc-section="catalog"]');
                            if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                        >
                          {sub.name}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>
        ) : null}
      </div>
    );
  }

  function renderPinned() {
    const s = sec("pinned_item");
    const pinned = items.filter((i) => i.pinned).slice(0, stall?.maxPinned ?? 0);
    if (!isSample && !isLiveEmpty && pinned.length === 0) return null;
    const first: StallItemData | undefined = pinned[0];
    const title = first ? first.title : isLiveEmpty ? "Your item" : str(s.title) || sample.pinnedTitle;
    const meta = isSamplePinned(first, sample)
      ? sample.pinnedMeta
      : first
      ? [first.size ? `Size ${first.size}` : "", first.condition].filter(Boolean).join(" · ")
      : isLiveEmpty ? "" : str(s.meta) || sample.pinnedMeta;
    const image = first ? (isSamplePinned(first, sample) ? sample.pinnedImage : first.photos[0] ?? "") : str(s.image) || sample.pinnedImage;
    const href = first ? itemHref(first) : isLiveEmpty ? null : sampleHref;
    const label = str(s.buttonLabel) || "View item";
    return (
      <section key="pinned_item" className="pc-stall-section" {...shell("pinned_item")}>
        <p className="pc-stall-kicker">
          <StallIcon set={icons} name="pin" />
          <span>{str(s.kicker) || "Pinned item"}</span>
        </p>
        <div className="pc-stall-feature-card">
          <div>
            <StallPhoto src={image} alt={title} />
            {!first && stall && !isLiveEmpty ? <span className="pc-stall-sample">Sample</span> : null}
          </div>
          <div className="pc-stall-feature-copy">
            {lookbook ? <span className="pc-stall-kicker">{str(s.kicker) || "Pinned item"}</span> : null}
            <h2>{title}</h2>
            {meta ? <p>{meta}</p> : null}
            {isLiveEmpty ? null : (
              <StallPrice
                price={first ? first.pricePounds : Number(s.price ?? sample.pinnedPrice) || 0}
                postage={first ? stallCardPostageMajor(first, postage ?? stall?.shipping) : sample.pinnedPostage}
                was={first?.wasPounds}
                digital={first?.digital}
                sale={first?.sale}
                from={first?.priceFrom}
              />
            )}
            {isLiveEmpty ? null : lookbook ? (
              <a href="#pc-stall-catalogue" className="pc-stall-btn is-primary">
                <span>{label}</span>
                <StallArrowRight />
              </a>
            ) : href ? (
              <a href={href} className="pc-stall-btn is-primary">
                <StallArrowRight />
                <span>{label}</span>
              </a>
            ) : (
              <button
                type="button"
                className="pc-stall-btn is-primary"
                onClick={() => setNotice({ place: "pinned", text: SAMPLE_ITEM_NOTE })}
              >
                <StallArrowRight />
                <span>{label}</span>
              </button>
            )}
            {noticeAt("pinned")}
          </div>
        </div>
        {pinned.length > 1 ? (
          <div className="pc-stall-grid pc-stall-pinned-more">{pinned.slice(1).map((i) => card(toCard(i)))}</div>
        ) : null}
      </section>
    );
  }

  function renderEmbed() {
    const s = sec("media_embed");
    const url = str(s.embedUrl);
    const title = pick(s.previewTitle, sample.embedTitle);
    if (!url && !(isSample && title)) return null;
    return (
      <section key="media_embed" className="pc-stall-embed" {...shell("media_embed")}>
        <StallEmbed
          embedUrl={url}
          accent={look.colours.accent}
          sample={
            isSample
              ? {
                  cover: str(s.previewCover) || sample.embedCover,
                  label: pick(s.previewProviderLabel, sample.embedProviderLabel),
                  title,
                  artist: pick(s.previewArtist, sample.embedArtist),
                }
              : null
          }
        />
      </section>
    );
  }

  function renderCatalog() {
    const s = sec("catalog");
    return (
      <section key="catalog" id={lookbook ? "pc-stall-catalogue" : undefined} className="pc-stall-section" {...shell("catalog")}>
        <div className="pc-stall-list-heading">
          <h2>{str(s.heading) || "Items"}</h2>
        </div>
        {lookbook && str(s.note) ? <p className="pc-stall-catalog-note">{str(s.note)}</p> : null}
        {s.showCategoryTabs !== false && categoryTree.length > 0 ? (
          <div ref={subcatWrapRef} className="pc-stall-cats-wrap">
            <div className="pc-stall-tabs" role="group" aria-label="Item categories">
              <button
                type="button"
                aria-pressed={activeCategory === "All"}
                className={`pc-stall-tab${activeCategory === "All" ? " is-active" : ""}`}
                onClick={() => {
                  setCategory("All");
                  setExpandedMainId(null);
                }}
              >
                {lookbook ? "All items" : "All"}
              </button>
              {categoryTree.map((node) => {
                const hasKids = node.children.length > 0;
                const childSelected = node.children.some((sub) => isNodeSelected(sub.id, sub.name));
                const active = isNodeSelected(node.id, node.name) || childSelected;
                const open = hasKids && expandedMainId === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    aria-pressed={active}
                    aria-expanded={hasKids ? open : undefined}
                    className={`pc-stall-tab${active ? " is-active" : ""}${hasKids ? " has-subs" : ""}`}
                    onClick={() => {
                      setCategory(selectVal(node.id, node.name));
                      if (hasKids) {
                        setExpandedMainId((prev) => (prev === node.id ? null : node.id));
                      } else {
                        setExpandedMainId(null);
                      }
                    }}
                  >
                    <span>{node.name}</span>
                    {hasKids ? (
                      <svg
                        viewBox="0 0 16 16"
                        width="12"
                        height="12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        style={{ marginLeft: 4, transform: open ? "rotate(180deg)" : undefined, transition: "transform 0.15s ease" }}
                      >
                        <path d="m4 6 4 4 4-4" />
                      </svg>
                    ) : null}
                  </button>
                );
              })}
            </div>
            {openTabNode ? (
              <div className="pc-stall-subtabs" role="group" aria-label={`${openTabNode.name} subcategories`}>
                <button
                  type="button"
                  aria-pressed={isNodeSelected(openTabNode.id, openTabNode.name)}
                  className={`pc-stall-subtab${isNodeSelected(openTabNode.id, openTabNode.name) ? " is-active" : ""}`}
                  onClick={() => setCategory(selectVal(openTabNode.id, openTabNode.name))}
                >
                  All {openTabNode.name}
                </button>
                {openTabNode.children.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    aria-pressed={isNodeSelected(sub.id, sub.name)}
                    className={`pc-stall-subtab${isNodeSelected(sub.id, sub.name) ? " is-active" : ""}`}
                    onClick={() => setCategory(selectVal(sub.id, sub.name))}
                  >
                    {sub.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {shown.length > 0 ? (
          <div className="pc-stall-grid">{shown.map(card)}</div>
        ) : (
          (() => {
            const empty = resolveStallEmptyFilter(activeCategory, categoryTree);
            return (
              <div className="pc-stall-empty" role="status">
                <p>No items in {empty.label} yet.</p>
                {activeCategory !== "All" ? (
                  <button
                    type="button"
                    className="pc-stall-empty-reset"
                    onClick={() => {
                      if (empty.resetValue) {
                        setCategory(empty.resetValue);
                      } else {
                        setCategory("All");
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
    );
  }

  function renderShare() {
    const s = sec("share_stall");
    // The demo shows the picture from the theme; a real stall always gets its own working code.
    const demoQr = stall ? undefined : str(s.qrImage) || sample.qrImage;
    const saveQr = () => {
      if (!downloadStallQR(address, link.split(".")[0], demoQr)) {
        setNotice({ place: "share", text: "Your browser could not save the picture. Take a screenshot instead." });
      }
    };
    return (
      <section key="share_stall" className="pc-stall-section pc-stall-sharing" {...shell("share_stall")}>
        <div className="pc-stall-qr-box">
          <StallQRCode url={address} fallbackImageSrc={demoQr} alt={`QR code for ${link}`} />
        </div>
        <div>
          <h2>
            <StallIcon set={icons} name="qr" />
            <span>{say("Share this stall", str(s.heading) || undefined)}</span>
          </h2>
          <p>{link}</p>
        </div>
        <div className="pc-stall-share-actions">
          <button type="button" className="pc-stall-btn" onClick={saveQr}>
            <StallIcon set={icons} name="download" />
            <span>{str(s.downloadLabel) || "Download QR"}</span>
          </button>
          <button type="button" className="pc-stall-btn" onClick={() => copyLink("share")}>
            <StallIcon set={icons} name="copy-link" />
            <span>{str(s.copyLabel) || "Copy link"}</span>
          </button>
          {noticeAt("share")}
        </div>
      </section>
    );
  }

  const jumpToSection = (sectionId: string) => {
    const el = document.querySelector(`[data-pc-section="${sectionId}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const mastNav = headerNav ? (
    <>
      <div className="pc-stall-nav-dropdown" ref={navRef}>
        <button
          type="button"
          className="pc-stall-nav-trigger"
          aria-expanded={navOpen}
          aria-haspopup="menu"
          onClick={() => setNavOpen((v) => !v)}
        >
          <span>Items</span>
          <svg
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{ transform: navOpen ? "rotate(180deg)" : undefined, transition: "transform 0.15s ease" }}
          >
            <path d="m4 6 4 4 4-4" />
          </svg>
        </button>
        {navOpen ? (
          <div className="pc-stall-nav-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              className={activeCategory === "All" ? "pc-stall-nav-item is-active" : "pc-stall-nav-item"}
              onClick={() => {
                setCategory("All");
                setExpandedMainId(null);
                setNavOpen(false);
                jumpToSection("catalog");
              }}
            >
              All items
            </button>
            {categoryTree.map((node) => {
              const active = isNodeSelected(node.id, node.name);
              return (
                <div key={node.id} className="pc-stall-nav-group">
                  <button
                    type="button"
                    role="menuitem"
                    className={active ? "pc-stall-nav-item is-active" : "pc-stall-nav-item"}
                    onClick={() => {
                      setCategory(selectVal(node.id, node.name));
                      setExpandedMainId(node.children.length > 0 ? node.id : null);
                      setNavOpen(false);
                      jumpToSection("catalog");
                    }}
                  >
                    {node.name}
                  </button>
                  {node.children.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      role="menuitem"
                      className={isNodeSelected(sub.id, sub.name) ? "pc-stall-nav-item pc-stall-nav-sub is-active" : "pc-stall-nav-item pc-stall-nav-sub"}
                      onClick={() => {
                        setCategory(selectVal(sub.id, sub.name));
                        setExpandedMainId(node.id);
                        setNavOpen(false);
                        jumpToSection("catalog");
                      }}
                    >
                      {sub.name}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
      <a href={shopHref} className="pc-stall-nav-link">
        {str(sec("shop_page").navLabel) || "Shop all"}
      </a>
      <a
        href="#share-stall"
        className="pc-stall-nav-link"
        onClick={(e) => {
          e.preventDefault();
          jumpToSection("share_stall");
        }}
      >
        {say("Share stall")}
      </a>
    </>
  ) : undefined;

  const render = (type: string): React.ReactNode => {
    switch (type) {
      case "stall_header":
        return <StallMasthead showSampleBadge={sec("header").showSampleBadge !== false} nav={mastNav} />;
      case "stall_profile":
        return renderProfile();
      case "stall_pinned_item":
        return renderPinned();
      case "stall_media_embed":
        return renderEmbed();
      case "stall_catalog":
        return renderCatalog();
      case "stall_reviews":
        // Hidden until real buyer reviews exist. Never show made-up stars.
        return null;
      case "newsletter":
        return (
          <div key="newsletter" data-pc-section="newsletter" style={{ gridColumn: "1 / -1", width: "100%" }}>
            <EditorSectionMarker sectionId="newsletter" isPreview={Boolean(isPreview)}>
              <NewsletterSection settings={{ ...sec("newsletter"), variant: "stall" }} isPreview={Boolean(isPreview)} sectionStyle={sectionStyle("newsletter")} />
            </EditorSectionMarker>
          </div>
        );
      case "stall_share":
        return renderShare();
      case "stall_footer":
        return <StallFooter reportLabel={reportLabel} />;
      default:
        return null;
    }
  };
  const bodyOrder = [...order.filter((id) => BODY_ORDER.includes(id)), ...BODY_ORDER.filter((id) => !order.includes(id))];
  // A section that is off may be left out of the list, so only listed sections show.
  const visible = order.length > 0 ? bodyOrder.filter((id) => order.includes(id)) : bodyOrder;

  return (
    <div className="pc-stall-main">
      {render("stall_header")}
      {visible.filter((id) => (id === "newsletter" ? sec(id).enabled === true : sec(id).enabled !== false)).map((id) => render(SECTION_TYPES[id]))}
      {render("stall_footer")}
    </div>
  );
}
