"use client";

/** The Home page blocks of Peg & Gable. */
import React from "react";
import Link from "next/link";
import { ArrowRight, Headphones, Layers, RotateCcw, Sparkles, Star, SwatchBook, Truck } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, useKitDefault, type KitSection } from "@/components/themes/shop-kit/shared";
import { sliderProducts } from "@/components/themes/shop-kit/sections";
import { NewsletterSection } from "@/components/themes/sections/newsletter";
import { buttonColourProps, SECOND_LOOK } from "@/lib/themes/buttonColours";
import { getCardPrice } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";
import ProductCard from "./ProductCard";
import QuickAdd from "./QuickAdd";
import { Stars } from "./ProductView";

/** A typed percentage, kept on the photo. */
const percent = (value: unknown): string => {
  const n = Number.parseFloat(str(value));
  return Number.isFinite(n) ? `${Math.min(100, Math.max(0, n))}%` : "50%";
};

/** Product labels placed on the large photo. */
function Spots({ s }: { s: KitSection }) {
  const { products, currency, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const sampleImage = useKitDefault("split_hero", "image");
  const chosen = (Array.isArray(s.spotProducts) ? s.spotProducts : [])
    .map((id) => products.find((p: any) => String(p.id) === String(id)))
    .filter(Boolean);
  // The design preview shows its sample labels; a live website only labels products the owner picked.
  const shown = chosen.length > 0 ? chosen : isPreview && str(s.image) === sampleImage ? [products[0], products[2]].filter(Boolean) : [];
  const places = list(s.spots);

  return (
    <>
      {shown.slice(0, places.length).map((product: any, i) => {
        const place = places[i];
        const style = {
          "--pg-x": percent(place.x),
          "--pg-y": percent(place.y),
          "--pg-mx": percent(place.phoneX),
          "--pg-my": percent(place.phoneY),
        } as React.CSSProperties;
        return (
          <div key={product.id} className="pg-spot" style={style}>
            <QuickAdd product={product} spot />
            <Link href={getStoreLink(productPath(product))} className="pg-spot-label">
              <span>{product.name}</span>
              <b>{formatPrice(getCardPrice(product).price, currency)}</b>
            </Link>
          </div>
        );
      })}
    </>
  );
}

/** The first button is ink on paper in this design; the accent is kept for sale badges. */
const INK_LOOK = { bg: "var(--pc-text)", fg: "var(--pc-bg)" };

function Hero({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const buttons = [
    { key: "buttonLabel", label: str(s.buttonLabel), href: kitHref(s.buttonLink, getStoreLink), look: INK_LOOK, ghost: false },
    { key: "secondLabel", label: str(s.secondLabel), href: kitHref(s.secondLink, getStoreLink), look: SECOND_LOOK, ghost: true },
  ].filter((b) => b.label && b.href);

  return (
    <section className="pg-hero">
      {str(s.image) ? (
        <picture>
          {str(s.mobileImage) ? <source media="(max-width: 760px)" srcSet={str(s.mobileImage)} /> : null}
          <img src={str(s.image)} alt={str(s.imageAlt)} />
        </picture>
      ) : null}
      <Spots s={s} />
      <div className="pg-hero-card">
        {str(s.eyebrow) ? (
          <p className="pg-mono" {...editable(isPreview, "eyebrow")}>
            {str(s.eyebrow)}
          </p>
        ) : null}
        {str(s.heading) ? (
          <h1 className="pc-heading" {...editable(isPreview, "heading")}>
            {str(s.heading)}
          </h1>
        ) : null}
        {str(s.text) ? (
          <p className="pg-hero-text" {...editable(isPreview, "text")}>
            {str(s.text)}
          </p>
        ) : null}
        {buttons.length > 0 ? (
          <div className="pg-hero-buttons">
            {buttons.map((b) => {
              const colours = buttonColourProps(s, b.key, b.ghost ? "second" : "main", b.look);
              return (
                <Link key={b.key} href={b.href} className={`pg-btn${b.ghost ? " pg-btn-ghost" : ""} ${colours.className}`} style={colours.style} data-pc-button="">
                  <span {...editable(isPreview, b.key)}>{b.label}</span>
                  <ArrowRight aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>
    </section>
  );
}

const TRUST_ICONS: Record<string, typeof Truck> = {
  delivery: Truck,
  returns: RotateCcw,
  samples: SwatchBook,
  support: Headphones,
  sparkles: Sparkles,
  layers: Layers,
};

function TrustBar({ s }: { s: KitSection }) {
  const items = list(s.items).filter((row) => str(row.text).trim());
  if (items.length === 0) return null;
  return (
    <section className="pg-trust">
      <ul className="kit-wrap">
        {items.map((row, i) => {
          const Icon = TRUST_ICONS[str(row.icon)];
          return (
            <li key={i}>
              {Icon ? <Icon aria-hidden="true" /> : null}
              <span>{str(row.text)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Head({ s, children }: { s: KitSection; children?: React.ReactNode }) {
  const { isPreview } = useStorefront();
  return (
    <div className="pg-head">
      {str(s.eyebrow) ? (
        <p className="pg-mono" {...editable(isPreview, "eyebrow")}>
          {str(s.eyebrow)}
        </p>
      ) : null}
      {str(s.heading) ? (
        <h2 className="pg-h2 pc-heading" {...editable(isPreview, "heading")}>
          {str(s.heading)}
        </h2>
      ) : null}
      {str(s.intro) ? (
        <p className="pg-head-text" {...editable(isPreview, "intro")}>
          {str(s.intro)}
        </p>
      ) : null}
      {children}
    </div>
  );
}

/** The products of one project. "Projects" in the menu lands here. */
function Edit({ s }: { s: KitSection }) {
  const { products } = useStorefront();
  const shown = sliderProducts(s, products);
  if (shown.length === 0) return null;
  return (
    <section className="pg-edit kit-wrap" id="projects">
      <Head s={s} />
      <ul className="pg-grid">
        {shown.map((product: any) => (
          <li key={product.id}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tile({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

function Rooms({ s }: { s: KitSection }) {
  const getStoreLink = useStoreLink();
  const tiles = list(s.tiles).filter((tile) => str(tile.image) || str(tile.title));
  if (tiles.length === 0) return null;
  return (
    <section className="pg-rooms kit-wrap" id="rooms">
      <Head s={s} />
      <ul>
        {tiles.map((tile, i) => (
          <li key={i}>
            <Tile href={kitHref(tile.link, getStoreLink)} className="pg-room">
              <span className="pg-room-photo">{str(tile.image) ? <img src={str(tile.image)} alt={str(tile.imageAlt)} loading="lazy" /> : null}</span>
              <span className="pg-room-name">
                {str(tile.title)}
                <ArrowRight aria-hidden="true" />
              </span>
              {str(tile.text) ? <span className="pg-room-text">{str(tile.text)}</span> : null}
            </Tile>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Materials({ s }: { s: KitSection }) {
  const getStoreLink = useStoreLink();
  const tiles = list(s.tiles).filter((tile) => str(tile.image) || str(tile.title));
  if (tiles.length === 0) return null;
  return (
    <section className="pg-mats kit-wrap">
      <Head s={s} />
      <ul>
        {tiles.map((tile, i) => {
          const href = kitHref(tile.link, getStoreLink);
          return (
            <li key={i}>
              <Tile href={href} className="pg-mat">
                <span className="pg-mat-photo">{str(tile.image) ? <img src={str(tile.image)} alt={str(tile.imageAlt)} loading="lazy" /> : null}</span>
                <span className="pg-mat-title pc-heading">{str(tile.title)}</span>
                {href && str(tile.linkLabel) ? (
                  <span className="pg-mat-link">
                    {str(tile.linkLabel)}
                    <ArrowRight aria-hidden="true" />
                  </span>
                ) : null}
              </Tile>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Customer words. The theme's sample quotes show in previews only; a live website shows
 * the quotes its owner typed, without a made-up average.
 */
function HomeReviews({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const rows = list(s.rows)
    .map((r) => ({ name: str(r.name), text: str(r.text), rating: Math.min(5, Math.max(0, Math.round(Number(r.rating) || 0))) }))
    .filter((r) => r.text.trim());
  if (rows.length === 0) return null;
  const average = rows.reduce((sum, r) => sum + r.rating, 0) / rows.length;
  return (
    <section className="pg-home-reviews kit-wrap">
      <Head s={s}>
        {isPreview ? (
          <p className="pg-score">
            <Stars average={average} />
            {average.toFixed(1)} / 5 · {str(s.countLabel).replace("{count}", String(rows.length))}
          </p>
        ) : null}
      </Head>
      <ul>
        {rows.map((review, i) => (
          <li key={i}>
            <figure>
              {review.rating > 0 ? (
                <span className="pg-quote-stars" role="img" aria-label={str(s.ratedLabel).replace("{average}", String(review.rating))}>
                  {Array.from({ length: review.rating }, (_, n) => (
                    <Star key={n} aria-hidden="true" />
                  ))}
                </span>
              ) : null}
              <blockquote>{review.text}</blockquote>
              {review.name ? <figcaption className="pg-mono">{review.name}</figcaption> : null}
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function renderHomeSection(s: KitSection): React.ReactNode {
  switch (s.type) {
    case "split_hero":
      return <Hero s={s} />;
    case "trust_bar":
      return <TrustBar s={s} />;
    case "product_slider":
      return <Edit s={s} />;
    case "collection_grid":
      return <Rooms s={s} />;
    case "materials":
      return <Materials s={s} />;
    case "home_reviews":
      return <HomeReviews s={s} />;
    case "newsletter":
      return (
        <div className="pg-news">
          <NewsletterSection settings={s} />
        </div>
      );
    default:
      return null;
  }
}
