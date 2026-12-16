"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { editable, kitHref, list, str, useOwnFacts, type KitSection } from "./shared";

function SectionHead({ s, children }: { s: KitSection; children?: React.ReactNode }) {
  const { isPreview } = useStorefront();
  if (!str(s.eyebrow) && !str(s.heading) && !children) return null;
  return (
    <div className="kit-head">
      <div>
        {str(s.eyebrow) ? (
          <p className="kit-eyebrow" {...editable(isPreview, "eyebrow")}>
            {str(s.eyebrow)}
          </p>
        ) : null}
        {str(s.heading) ? (
          <h2 className="kit-title pc-heading" {...editable(isPreview, "heading")}>
            {str(s.heading)}
          </h2>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export function SplitHero({ s }: { s: KitSection }) {
  const getStoreLink = useStoreLink();
  const panels = list(s.panels).slice(0, 3);
  if (panels.length === 0) return null;
  return (
    <section className="kit-hero" data-count={panels.length} data-height={str(s.height, "tall")}>
      {panels.map((panel, i) => {
        const href = kitHref(panel.buttonLink, getStoreLink);
        const colours = buttonColourProps(panel, "buttonLabel", "main", { bg: "var(--pc-accent)", fg: "var(--pc-accent-text)" });
        const Heading = i === 0 ? "h1" : "h2";
        const hasWords = str(panel.eyebrow) || str(panel.heading) || str(panel.text) || str(panel.buttonLabel);
        return (
          <div key={i} className="kit-hero-panel">
            {str(panel.image) ? (
              <picture>
                {str(panel.mobileImage) ? <source media="(max-width: 767px)" srcSet={str(panel.mobileImage)} /> : null}
                <img src={str(panel.image)} alt="" />
              </picture>
            ) : null}
            {hasWords ? (
              <div className="kit-hero-card">
                {str(panel.eyebrow) ? <p className="kit-eyebrow">{str(panel.eyebrow)}</p> : null}
                {str(panel.heading) ? <Heading className="kit-display pc-heading">{str(panel.heading)}</Heading> : null}
                {str(panel.text) ? <p>{str(panel.text)}</p> : null}
                {href && str(panel.buttonLabel) ? (
                  <Link href={href} className={`kit-pill ${colours.className}`} style={colours.style}>
                    {str(panel.buttonLabel)}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

/** Picked products in the owner's order, otherwise the newest ones. */
export function sliderProducts(s: KitSection, products: any[]): any[] {
  const ids = Array.isArray(s.productIds) ? s.productIds.map(String) : [];
  const picked = ids.map((id) => products.find((p) => String(p.id) === id)).filter(Boolean);
  const limit = Math.min(Math.max(Number(s.limit) || 8, 1), 24);
  return picked.length > 0 ? picked : products.slice(0, limit);
}

export function ProductSlider({ s }: { s: KitSection }) {
  const { products, currency, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const track = useRef<HTMLUListElement>(null);
  const shown = sliderProducts(s, products);
  if (shown.length === 0) return null;
  const href = kitHref(s.link, getStoreLink);
  const move = (direction: 1 | -1) =>
    track.current?.scrollBy({ left: direction * track.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section className="kit-section kit-wrap">
      <SectionHead s={s}>
        <div className="kit-slider-tools">
          {href && str(s.linkLabel) ? (
            <Link href={href} className="kit-text-link">
              <span {...editable(isPreview, "linkLabel")}>{str(s.linkLabel)}</span>
            </Link>
          ) : null}
          <button type="button" className="kit-arrow" onClick={() => move(-1)} aria-label={t.previous}>
            <ArrowLeft aria-hidden="true" />
          </button>
          <button type="button" className="kit-arrow" onClick={() => move(1)} aria-label={t.next}>
            <ArrowRight aria-hidden="true" />
          </button>
        </div>
      </SectionHead>
      <ul className="kit-slider" ref={track}>
        {shown.map((product: any) => {
          const price = getCardPrice(product);
          return (
            <li key={product.id}>
              <Link href={getStoreLink(productPath(product))} className="kit-card">
                <span className="kit-card-photo">
                  <img src={getProductCardImageSrc(product.image_urls ?? product.images)} alt="" loading="lazy" />
                </span>
                <span className="kit-card-name">{product.name}</span>
                <span className="kit-card-price">
                  {formatPrice(price.price, currency)}
                  {price.wasPrice && price.wasPrice > price.price ? (
                    <s>{formatPrice(price.wasPrice, currency)}</s>
                  ) : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function CollectionGrid({ s }: { s: KitSection }) {
  const getStoreLink = useStoreLink();
  const tiles = list(s.tiles);
  if (tiles.length === 0) return null;
  return (
    <section className="kit-section kit-wrap">
      <SectionHead s={s} />
      <ul className="kit-grid" data-columns={str(s.columns, "4")}>
        {tiles.map((tile, i) => {
          const href = kitHref(tile.link, getStoreLink);
          const body = (
            <>
              <span className="kit-tile-photo">{str(tile.image) ? <img src={str(tile.image)} alt="" loading="lazy" /> : null}</span>
              {str(tile.title) ? <span className="kit-tile-title pc-heading">{str(tile.title)}</span> : null}
              {str(tile.text) ? <span className="kit-muted">{str(tile.text)}</span> : null}
              {href && str(tile.buttonLabel) ? <span className="kit-text-link">{str(tile.buttonLabel)}</span> : null}
            </>
          );
          return (
            <li key={i}>
              {href ? (
                <Link href={href} className="kit-tile">
                  {body}
                </Link>
              ) : (
                <div className="kit-tile">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A spec row that names a collection only shows on products in that collection. */
export function specRowsFor(rows: KitSection[], product: any): KitSection[] {
  const own = new Set(
    [
      product?.category_id,
      product?.categories?.id,
      product?.categories?.slug,
      product?.categories?.name,
      ...(product?.product_categories ?? []).flatMap((pc: any) => [
        pc?.category_id,
        pc?.categories?.id,
        pc?.categories?.slug,
        pc?.categories?.name,
      ]),
    ]
      .filter(Boolean)
      .map((v) => String(v).trim().toLowerCase())
  );
  return rows.filter((row) => str(row.label) && str(row.value) && (!str(row.category) || own.has(str(row.category).trim().toLowerCase())));
}

/** Fit notes and specs under the buy area on the product page. */
export function ProductNotes({ product, sizeGuide, specs }: { product: any; sizeGuide: KitSection; specs: KitSection }) {
  const { isPreview } = useStorefront();
  const ownNotes = useOwnFacts("size_guide", "fitNotes", sizeGuide.fitNotes);
  const ownSpecs = useOwnFacts("product_specs", "rows", specs.rows);
  const notes = sizeGuide.enabled !== false && ownNotes ? str(sizeGuide.fitNotes).trim() : "";
  const rows = specs.enabled !== false && ownSpecs ? specRowsFor(list(specs.rows), product) : [];
  if (!notes && rows.length === 0) return null;
  return (
    <div className="kit-notes">
      {rows.length > 0 ? (
        <div data-editor-section={isPreview ? "product_specs" : undefined}>
          <h2 className="kit-eyebrow">{str(specs.heading)}</h2>
          <dl>
            {rows.map((row, i) => (
              <div key={i}>
                <dt>{str(row.label)}</dt>
                <dd>{str(row.value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {notes ? (
        <div data-editor-section={isPreview ? "size_guide" : undefined}>
          <h2 className="kit-eyebrow">{str(sizeGuide.fitHeading)}</h2>
          <p>{notes}</p>
        </div>
      ) : null}
    </div>
  );
}

/** The kit's own page blocks; null means the shared section renderer draws it. */
export function renderKitSection(s: KitSection): React.ReactNode {
  switch (s.type) {
    case "split_hero":
      return <SplitHero s={s} />;
    case "product_slider":
      return <ProductSlider s={s} />;
    case "collection_grid":
      return <CollectionGrid s={s} />;
    default:
      return null;
  }
}
