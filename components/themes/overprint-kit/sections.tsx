"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { sliderProducts } from "@/components/themes/shop-kit/sections";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";
import Icon from "./icons";
import OverprintProductCard from "./ProductCard";
import { useRowScroll } from "./useRowScroll";

/** The owner's own picks, else products tagged for this section, else the newest ones. */
function sectionProducts(s: KitSection, products: any[], key: string, fallbackLimit: number): any[] {
  if (Array.isArray(s.products) && s.products.length > 0) return sliderProducts(s, products);
  const limit = Number(s.limit) || fallbackLimit;
  const tagged = products.filter((p) => p?.custom_content?.section === key);
  return (tagged.length > 0 ? tagged : products).slice(0, limit);
}

function StampLink({ s, labelKey, linkKey, fallback }: { s: KitSection; labelKey: string; linkKey: string; fallback: string }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const label = str(s[labelKey]).trim();
  if (!label) return null;
  return (
    <Link href={kitHref(s[linkKey] || fallback, getStoreLink)} className="op-btn-stamp">
      <span {...editable(isPreview, labelKey)}>{label}</span>
    </Link>
  );
}

function Heading({ s, as: Tag = "h2" }: { s: KitSection; as?: "h1" | "h2" }) {
  const { isPreview } = useStorefront();
  const heading = str(s.heading).trim();
  return heading ? (
    <Tag className="op-heading-outline" {...editable(isPreview, "heading")}>
      {heading}
    </Tag>
  ) : null;
}

function DropsGrid({ s }: { s: KitSection }) {
  const { products, isPreview } = useStorefront();
  const shown = sectionProducts(s, products, "drops", 8);
  const empty = shown.length === 0;
  return (
    <section className={`op-section op-section--drops${empty ? " is-empty" : ""}`}>
      <div className="op-wrap">
        <div className="op-section-head">
          <Heading s={s} as="h1" />
          {empty ? null : <StampLink s={s} labelKey="linkLabel" linkKey="link" fallback="/collections/all" />}
        </div>
        {empty ? (
          <p className="op-collection-empty" {...editable(isPreview, "emptyText")}>
            {str(s.emptyText)}
          </p>
        ) : (
          <div className="op-product-grid">
            {shown.map((p: any) => (
              <OverprintProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function CollectionTiles({ s }: { s: KitSection }) {
  const getStoreLink = useStoreLink();
  const tiles = list(s.tiles).filter((tile) => str(tile.title).trim() || str(tile.image).trim());
  if (tiles.length === 0) return null;
  return (
    <section className="op-section op-section--collections">
      <div className="op-wrap">
        <div className="op-collection-grid">
          {tiles.map((tile, i) => (
            <Link key={`${str(tile.title)}-${i}`} href={kitHref(tile.link || "/collections/all", getStoreLink)} className="op-collection-tile">
              {str(tile.image) ? <img src={str(tile.image)} alt={str(tile.alt)} style={{ objectPosition: str(tile.focus) || "center 22%" }} loading="lazy" /> : null}
              {str(tile.title) ? <span className="op-collection-tile__title">{str(tile.title)}</span> : null}
              <span className="op-collection-tile__arrow" aria-hidden="true">
                <Icon name="up-right" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function ProductCarousel({ s, sectionKey, className, centered = false }: { s: KitSection; sectionKey: string; className: string; centered?: boolean }) {
  const { products } = useStorefront();
  const { ref: rowRef, ...row } = useRowScroll<HTMLDivElement>(".op-product-card", 20);
  const shown = sectionProducts(s, products, sectionKey, 5);
  if (shown.length === 0) return null;
  const button = <StampLink s={s} labelKey="linkLabel" linkKey="link" fallback="/collections/all" />;
  return (
    <section className={`op-section ${className}`}>
      <div className="op-wrap">
        <div className={`op-section-head${centered ? " op-section-head--center" : ""}`}>
          <Heading s={s} />
          {centered ? null : button}
        </div>
        <div className="op-carousel-wrap">
          <button type="button" className="op-carousel-arrow op-carousel-arrow--prev" hidden={row.start} onClick={() => row.move(-1)} aria-label="Previous products">
            <Icon name="left" />
          </button>
          <div className="op-product-row" ref={rowRef}>
            {shown.map((p: any) => (
              <OverprintProductCard key={p.id} product={p} />
            ))}
          </div>
          <button type="button" className="op-carousel-arrow op-carousel-arrow--next" hidden={row.end} onClick={() => row.move(1)} aria-label="More products">
            <Icon name="right" />
          </button>
          <div className="op-row-progress" aria-hidden="true">
            <span className="op-row-progress__bar" style={row.bar} />
          </div>
        </div>
        {centered ? <div className="op-section-foot-center">{button}</div> : null}
      </div>
    </section>
  );
}

function BrandStory({ s }: { s: KitSection }) {
  const { isPreview, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  const desktop = str(s.image);
  const mobile = str(s.mobileImage) || desktop;
  const text = str(s.text).trim();
  // The first sentence is set bold on its own line, as in the design.
  const [, lead = text, rest = ""] = text.match(/^(.+?[.!?])\s+([\s\S]+)$/) ?? [];
  const link = s.link || "/about";
  // A shop without a published About page gets no dead button.
  const label = isPreview || !isUnpublishedPageLink(link, settings?.publishedPageSlugs) ? str(s.buttonLabel).trim() : "";
  return (
    <section className="op-story">
      {desktop || mobile ? (
        <picture className="op-story__media">
          <source media="(max-width: 767px)" srcSet={mobile} />
          <img src={desktop || mobile} alt={str(s.imageAlt)} loading="lazy" />
        </picture>
      ) : null}
      <div className="op-story__scrim" aria-hidden="true" />
      <div className="op-wrap op-story__content">
        <h2 className="op-story__heading">
          <span {...editable(isPreview, "headingLine1")}>{str(s.headingLine1)}</span>
          {str(s.headingLine2) ? (
            <>
              {" "}
              <span className="op-story__heading-accent" {...editable(isPreview, "headingLine2")}>
                {str(s.headingLine2)}
              </span>
            </>
          ) : null}
        </h2>
        {text ? (
          <p className="op-story__copy" {...editable(isPreview, "text")}>
            <strong>{lead}</strong>
            {rest ? (
              <>
                <br />
                {rest}
              </>
            ) : null}
          </p>
        ) : null}
        {label ? (
          <Link href={kitHref(link, getStoreLink)} className="op-btn-stamp op-btn-stamp--on-dark">
            <span {...editable(isPreview, "buttonLabel")}>{label}</span>
            <Icon name="right" className="op-btn-arrow" />
          </Link>
        ) : null}
      </div>
    </section>
  );
}

/** Scrolling marks; also closes the product and wishlist pages. Hidden until the owner adds a logo. */
export function LogoStrip({ s, marked = false }: { s: KitSection; marked?: boolean }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const logos = list(s.logos).filter((row) => str(row.image).trim() || str(row.name).trim());
  if (!s.type || s.enabled === false || logos.length === 0) return null;
  const scroll = s.scroll !== false;
  return (
    <section className={`op-logo-strip${scroll ? "" : " is-still"}`} aria-label={str(s.label, "Logos")} data-editor-section={marked && isPreview ? "overprint_logos" : undefined}>
      <div className="op-marquee-track op-logo-strip__track">
        {(scroll ? [0, 1, 2, 3] : [0]).map((group) => (
          <div key={group} className="op-marquee-group op-logo-strip__group" aria-hidden={group > 0 || undefined}>
            {logos.map((logo, i) => {
              const href = group === 0 ? kitHref(logo.link, getStoreLink) : "";
              const mark = str(logo.image) ? <img src={str(logo.image)} alt={group > 0 ? "" : str(logo.name)} /> : <span className="op-logo-mark-text">{str(logo.name)}</span>;
              return href ? (
                <Link key={i} href={href} className="op-logo-strip__item">
                  {mark}
                </Link>
              ) : (
                <span key={i} className="op-logo-strip__item">
                  {mark}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

export function renderOverprintSection(section: KitSection): React.ReactNode {
  switch (section.type) {
    case "overprint_drops":
      return <DropsGrid s={section} />;
    case "overprint_collections":
      return <CollectionTiles s={section} />;
    case "overprint_second_pass":
      return <ProductCarousel s={section} sectionKey="second-pass" className="op-section--row" />;
    case "overprint_story":
      return <BrandStory s={section} />;
    case "overprint_classics":
      return <ProductCarousel s={section} sectionKey="classics" centered className="op-section--classics" />;
    case "overprint_logos":
      return <LogoStrip s={section} />;
    // Settings and pages that are drawn elsewhere (popup, search, cards, page views), never as a homepage block.
    case "overprint_promo_popup":
    case "overprint_lookbook":
    case "overprint_colours":
    case "search_overlay":
    case "product_cards":
    case "collection_page":
    case "wishlist_page":
    default:
      return null;
  }
}
