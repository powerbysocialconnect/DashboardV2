"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { sliderProducts } from "@/components/themes/shop-kit/sections";
import OverprintProductCard from "./ProductCard";

function pickSectionProducts(s: KitSection, products: any[], sectionKey: string, fallbackLimit: number): any[] {
  const picked = sliderProducts(s, products);
  if (Array.isArray(s.products) && s.products.length > 0) return picked;
  const tagged = products.filter((p) => p?.custom_content?.section === sectionKey);
  if (tagged.length > 0) return tagged.slice(0, Number(s.limit) || fallbackLimit);
  return products.slice(0, Number(s.limit) || fallbackLimit);
}

function DropsGrid({ s }: { s: KitSection }) {
  const { products, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const shown = pickSectionProducts(s, products, "drops", 8);
  const href = kitHref(s.link || "/collections/all", getStoreLink);

  return (
    <section className="op-section op-section--drops">
      <div className="op-wrap">
        <div className="op-section-head">
          {str(s.heading) ? (
            <h1 className="op-heading-outline" {...editable(isPreview, "heading")}>
              {str(s.heading)}
            </h1>
          ) : (
            <span />
          )}
          {href && str(s.linkLabel) ? (
            <Link href={href} className="op-btn">
              <span {...editable(isPreview, "linkLabel")}>{str(s.linkLabel)}</span>
            </Link>
          ) : null}
        </div>
        <div className="op-grid-4">
          {shown.map((p: any) => (
            <OverprintProductCard key={p.id} product={p} />
          ))}
        </div>
      </div>
    </section>
  );
}

function CollectionTiles({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const tiles = list(s.tiles).filter((t) => str(t.title).trim() || str(t.image).trim());
  if (tiles.length === 0) return null;

  return (
    <section className="op-section op-section--collections">
      <div className="op-wrap">
        <div className="op-collection-grid">
          {tiles.map((tile, i) => {
            const href = kitHref(tile.link || "/collections/all", getStoreLink);
            return (
              <Link key={`${str(tile.title)}-${i}`} href={href} className="op-collection-tile">
                {str(tile.image) ? (
                  <img
                    src={str(tile.image)}
                    alt={str(tile.alt) || str(tile.title)}
                    style={{ objectPosition: str(tile.focus, "center 22%") }}
                    loading="lazy"
                  />
                ) : null}
                {str(tile.title) ? <span className="op-collection-tile-title">{str(tile.title)}</span> : null}
                <span className="op-collection-tile-arrow" aria-hidden="true">
                  <ArrowUpRight size={18} strokeWidth={2} />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function ProductCarousel({
  s,
  sectionKey,
  centered = false,
  className = "",
}: {
  s: KitSection;
  sectionKey: string;
  centered?: boolean;
  className?: string;
}) {
  const { products, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const trackRef = useRef<HTMLDivElement>(null);
  const shown = pickSectionProducts(s, products, sectionKey, 5);
  const href = kitHref(s.link || "/collections/all", getStoreLink);

  const scrollTrack = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>(".op-card");
    const step = card ? card.offsetWidth + 20 : 320;
    el.scrollBy({ left: dir * step, behavior: "smooth" });
  };

  if (shown.length === 0) return null;

  return (
    <section className={`op-section ${className}`}>
      <div className="op-wrap">
        <div className={`op-section-head${centered ? " op-section-head--center" : ""}`}>
          {str(s.heading) ? (
            <h2 className="op-heading-outline" {...editable(isPreview, "heading")}>
              {str(s.heading)}
            </h2>
          ) : (
            <span />
          )}
          {!centered && href && str(s.linkLabel) ? (
            <Link href={href} className="op-btn">
              <span {...editable(isPreview, "linkLabel")}>{str(s.linkLabel)}</span>
            </Link>
          ) : null}
        </div>

        <div className="op-carousel-wrap">
          <button type="button" className="op-carousel-arrow op-carousel-arrow--prev" onClick={() => scrollTrack(-1)} aria-label="Scroll left">
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
          <div className="op-product-row" ref={trackRef}>
            {shown.map((p: any) => (
              <OverprintProductCard key={p.id} product={p} />
            ))}
          </div>
          <button type="button" className="op-carousel-arrow op-carousel-arrow--next" onClick={() => scrollTrack(1)} aria-label="Scroll right">
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>

        {centered && href && str(s.linkLabel) ? (
          <div className="op-section-foot-center">
            <Link href={href} className="op-btn">
              <span {...editable(isPreview, "linkLabel")}>{str(s.linkLabel)}</span>
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function BrandStory({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const href = kitHref(s.link || "/about", getStoreLink);
  const desktop = str(s.image);
  const mobile = str(s.mobileImage) || desktop;

  return (
    <section className="op-story">
      {desktop || mobile ? (
        <picture className="op-story-media">
          <source media="(max-width: 767px)" srcSet={mobile} />
          <img src={desktop || mobile} alt={str(s.imageAlt)} loading="lazy" />
        </picture>
      ) : null}
      <div className="op-story-scrim" aria-hidden="true" />
      <div className="op-wrap op-story-content">
        <h2 className="op-story-heading">
          {str(s.headingLine1) ? <span {...editable(isPreview, "headingLine1")}>{str(s.headingLine1)}</span> : null}
          {str(s.headingLine2) ? (
            <span className="op-story-accent" {...editable(isPreview, "headingLine2")}>
              {str(s.headingLine2)}
            </span>
          ) : null}
        </h2>
        {str(s.text) ? (
          <p className="op-story-copy" {...editable(isPreview, "text")}>
            {str(s.text)}
          </p>
        ) : null}
        {href && str(s.buttonLabel) ? (
          <Link href={href} className="op-btn op-btn--on-dark">
            <span {...editable(isPreview, "buttonLabel")}>{str(s.buttonLabel)}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function LogoStrip({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const logos = list(s.logos).filter((row) => str(row.image).trim() || str(row.name).trim());
  // Live stores hide the logo strip until the owner supplies real marks
  if (logos.length === 0) return null;
  const scroll = s.scroll !== false;

  const renderGroup = (ariaHidden?: boolean) => (
    <div className="op-marquee-group op-logo-group" aria-hidden={ariaHidden || undefined}>
      {logos.map((logo, i) => {
        const href = kitHref(logo.link, getStoreLink);
        const content = str(logo.image) ? (
          <img src={str(logo.image)} alt={ariaHidden ? "" : str(logo.name)} />
        ) : (
          <span className="op-logo-mark-text">{str(logo.name)}</span>
        );
        return href && !ariaHidden ? (
          <Link key={`${str(logo.name)}-${i}`} href={href} className="op-logo-item" aria-label={str(logo.name)}>
            {content}
          </Link>
        ) : (
          <span key={`${str(logo.name)}-${i}`} className="op-logo-item">
            {content}
          </span>
        );
      })}
    </div>
  );

  return (
    <section
      className={`op-logo-strip${scroll ? " is-scrolling" : ""}`}
      aria-label="Partner marks"
      data-editor-section={isPreview ? "overprint_logos" : undefined}
    >
      <div className="op-marquee-track" tabIndex={scroll ? 0 : undefined}>
        {renderGroup(false)}
        {scroll ? renderGroup(true) : null}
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
    case "overprint_promo_popup":
    case "overprint_lookbook":
    case "overprint_colours":
    case "search_overlay":
    case "product_cards":
    case "collection_page":
      return null;
    default:
      return null;
  }
}
