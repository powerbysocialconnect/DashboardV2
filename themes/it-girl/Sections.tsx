"use client";

import React from "react";
import Link from "next/link";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";

const IMG = "/themes/it-girl";

function safeHref(raw: unknown, getStoreLink: (p: string) => string): string {
  const s = String(raw || "/").trim();
  if (!s) return getStoreLink("/");
  if (/^https?:\/\//i.test(s) || s.startsWith("#")) return s;
  return getStoreLink(s);
}

function clampTilt(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-4, Math.min(4, n));
}

function PolaroidTile({
  image,
  alt,
  label,
  href,
  rotate = 0,
  caption = true,
  extraClass = "",
  eager = false,
  getStoreLink,
}: {
  image: string;
  alt?: string;
  label?: string;
  href?: string;
  rotate?: number;
  caption?: boolean;
  extraClass?: string;
  eager?: boolean;
  getStoreLink: (p: string) => string;
}) {
  const inner = (
    <>
      <span className="ig-polaroid-photo">
        <img src={image} alt={alt || label || ""} loading={eager ? "eager" : "lazy"} />
      </span>
      {caption && label ? (
        <span className="ig-polaroid-caption">
          <span>{label}</span>
        </span>
      ) : null}
    </>
  );

  const cls = ["ig-polaroid", caption ? "" : "ig-no-caption", extraClass].filter(Boolean).join(" ");
  const style: React.CSSProperties = { transform: `rotate(${clampTilt(rotate)}deg)` };

  if (href) {
    return (
      <Link href={safeHref(href, getStoreLink)} className={cls} style={style}>
        {inner}
      </Link>
    );
  }
  return (
    <div className={cls} style={style}>
      {inner}
    </div>
  );
}

export function ItGirlHeroSection({ section }: { section: any }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const centerImage = section.centerImage || `${IMG}/hero/center.jpg`;
  const centerAlt = section.centerAlt || "Model wearing a blush satin one-shoulder mini dress";
  const script = section.script ?? "the";
  const headline = section.headline ?? "BLUSH EDIT";
  const subline = section.subline ?? "Dresses, heels and bags for getting dressed up.";
  const ctaLabel = section.ctaLabel ?? "SHOP NEW ARRIVALS";
  const ctaHref = section.ctaHref || "/collections/all";
  const prints = Array.isArray(section.prints)
    ? section.prints
    : isPreview
    ? [
        { image: `${IMG}/hero/print-1.jpg`, alt: "Blush satin mini dress", slot: "tl", rotate: -4 },
        { image: `${IMG}/hero/print-2.jpg`, alt: "Satin blush heels", slot: "bl", rotate: 4 },
        { image: `${IMG}/hero/print-3.jpg`, alt: "Deep burgundy structured handbag", slot: "tr", rotate: 4 },
        { image: `${IMG}/hero/print-4.jpg`, alt: "Ruffled blush mini dress profile", slot: "br", rotate: -4 },
      ]
    : [];

  return (
    <section className="ig-hero" aria-label={headline || "Featured edit"}>
      <div className="ig-hero-stage">
        <div className="ig-hero-center-wrap">
          <img
            className="ig-hero-center-img"
            src={centerImage}
            alt={centerAlt}
            data-editor-field={isPreview ? "centerImage" : undefined}
          />
        </div>
        <div className="ig-hero-scrim" aria-hidden="true" />
        <div data-editor-repeater={isPreview ? "prints" : undefined}>
          {prints.slice(0, 4).map((p: any, idx: number) => (
            <PolaroidTile
              key={`${p.slot || idx}-${idx}`}
              image={p.image || `${IMG}/hero/print-${idx + 1}.jpg`}
              alt={p.alt || ""}
              rotate={Number(p.rotate) || 0}
              caption={false}
              eager
              extraClass={`ig-hero-print ig-slot-${p.slot || "tl"}`}
              getStoreLink={getStoreLink}
            />
          ))}
        </div>
        <div className="ig-hero-copy">
          <h1 className="ig-hero-heading">
            {script && (
              <span className="ig-hero-script" data-editor-field={isPreview ? "script" : undefined}>
                {script}
              </span>
            )}
            <span className="ig-hero-serif" data-editor-field={isPreview ? "headline" : undefined}>
              {headline}
            </span>
          </h1>
          {subline && (
            <p className="ig-hero-subline" data-editor-field={isPreview ? "subline" : undefined}>
              {subline}
            </p>
          )}
          {ctaLabel && (
            <Link
              className="ig-btn ig-btn-primary"
              href={safeHref(ctaHref, getStoreLink)}
              data-editor-field={isPreview ? "ctaLabel" : undefined}
            >
              {ctaLabel}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

export function ItGirlCategoriesSection({ section }: { section: any }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const script = section.script ?? "Shop";
  const headline = section.headline ?? "OUR CATEGORIES";
  const items = Array.isArray(section.items)
    ? section.items
    : isPreview
    ? [
        { label: "Dresses", image: `${IMG}/categories/dresses.jpg`, alt: "Rose satin corset midi dress", href: "/collections/dresses", rotate: -2 },
        { label: "Heels", image: `${IMG}/categories/heels.jpg`, alt: "Metallic pink strappy stiletto heels", href: "/collections/heels", rotate: 2 },
        { label: "Bags", image: `${IMG}/categories/bags.jpg`, alt: "Blush structured shoulder bag", href: "/collections/bags", rotate: -2 },
        { label: "Occasionwear", image: `${IMG}/categories/occasionwear.jpg`, alt: "Black satin cowl-neck evening dress", href: "/collections/occasionwear", rotate: 2 },
      ]
    : [];

  if (!isPreview && items.length === 0) return null;

  return (
    <section className="ig-categories-section">
      <div className="ig-categories-inner">
        <h2 className="ig-mixed-heading">
          {script && <em data-editor-field={isPreview ? "script" : undefined}>{script}</em>}{" "}
          <span data-editor-field={isPreview ? "headline" : undefined}>{headline}</span>
        </h2>
        <div className="ig-categories-grid" data-editor-repeater={isPreview ? "items" : undefined}>
          {items.map((item: any, idx: number) => (
            <PolaroidTile
              key={`${item.label || idx}-${idx}`}
              image={item.image || `${IMG}/categories/dresses.jpg`}
              alt={item.alt || item.label || ""}
              label={item.label || ""}
              href={item.href || "/collections/all"}
              rotate={Number(item.rotate) || 0}
              caption
              getStoreLink={getStoreLink}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export function ItGirlProductRowSection({
  section,
  products,
  currency,
}: {
  section: any;
  products: any[];
  currency?: string;
}) {
  const { isPreview, wishlistEnabled } = useStorefront();
  const getStoreLink = useStoreLink();
  const headline = section.headline ?? "NEW ARRIVALS";
  const viewAllLabel = section.viewAllLabel ?? "View all";
  const viewAllHref = section.viewAllHref || "/collections/all";
  const limit = Number(section.limit) > 0 ? Number(section.limit) : 4;
  const showWishlist = section.showWishlist !== false && wishlistEnabled;
  const showSwatches = section.showSwatches !== false;

  const pickedIds: string[] = Array.isArray(section.productIds) ? section.productIds : [];
  if (!isPreview && section.type === "it_girl_best_sellers" && pickedIds.length === 0) {
    return null;
  }
  const list = pickedIds.length > 0
    ? pickedIds
        .map((id) => products.find((p) => String(p.id) === String(id)))
        .filter(Boolean)
    : products.slice(0, limit);

  return (
    <section className="ig-products-section">
      <div className="ig-products-inner">
        <div className="ig-ruled-heading">
          <h2 data-editor-field={isPreview ? "headline" : undefined}>{headline}</h2>
        </div>
        {viewAllLabel && (
          <div className="ig-view-all-wrap">
            <Link
              href={safeHref(viewAllHref, getStoreLink)}
              className="ig-view-all-link"
              data-editor-field={isPreview ? "viewAllLabel" : undefined}
            >
              {viewAllLabel}
            </Link>
          </div>
        )}
        <div className="ig-product-grid">
          {list.map((p: any, idx: number) => {
            const href = p.handle || p.id
              ? getStoreLink(productPath({ id: String(p.id || ""), handle: p.handle || null }))
              : getStoreLink("/collections/all");
            const img = p.image_url || p.image || p.image_urls?.[0] || p.images?.[0] || `${IMG}/products/rosie-satin-mini.jpg`;
            const priceVal = typeof p.price === "number" ? p.price : Number(p.price || 0);
            const swatchHex = p.swatchHex || p.color || "";
            return (
              <article key={p.id || idx} className="ig-product-card">
                <div className="ig-product-media">
                  <Link href={href} className="ig-product-link" aria-label={`View ${p.name}`}>
                    <img src={img} alt={p.name || ""} loading="lazy" />
                  </Link>
                  {showWishlist && p.id && (
                    <span className="ig-card-wish">
                      <WishlistButton productId={String(p.id)} />
                    </span>
                  )}
                </div>
                <h3 className="ig-product-name">
                  <Link href={href} className="ig-product-link">
                    {p.name}
                  </Link>
                </h3>
                <p className="ig-product-price">{formatPrice(priceVal, currency ?? "")}</p>
                {showSwatches && swatchHex && (
                  <div className="ig-product-swatch-row">
                    <span
                      className="ig-swatch"
                      style={{ backgroundColor: swatchHex }}
                      aria-hidden="true"
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function ItGirlFeatureBannerSection({ section }: { section: any }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const image = section.image || `${IMG}/feature/party.jpg`;
  const alt = section.alt || "Two friends wearing burgundy and blush satin dresses";
  const script = section.script ?? "";
  const headline = section.headline ?? "";
  const subline = section.subline ?? "";
  const ctaLabel = section.ctaLabel ?? "";
  const ctaHref = section.ctaHref || "/collections/all";

  if (!isPreview && !script && !headline && !subline && !ctaLabel) return null;

  return (
    <section className="ig-feature-banner">
      <div className="ig-feature-inner">
        <div className="ig-feature-media">
          <img
            src={image}
            alt={alt}
            data-editor-field={isPreview ? "image" : undefined}
          />
        </div>
        <div className="ig-feature-panel">
          {script && (
            <p className="ig-feature-script" data-editor-field={isPreview ? "script" : undefined}>
              {script}
            </p>
          )}
          <h2 className="ig-feature-headline" data-editor-field={isPreview ? "headline" : undefined}>
            {headline}
          </h2>
          {subline && (
            <p className="ig-feature-subline" data-editor-field={isPreview ? "subline" : undefined}>
              {subline}
            </p>
          )}
          {ctaLabel && (
            <Link
              href={safeHref(ctaHref, getStoreLink)}
              className="ig-btn ig-btn-primary"
              data-editor-field={isPreview ? "ctaLabel" : undefined}
            >
              {ctaLabel}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

export function ItGirlShopTheLookSection({ section }: { section: any }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const headline = section.headline ?? "SHOP THE LOOK";
  const items = Array.isArray(section.items)
    ? section.items
    : isPreview
    ? [
        { label: "Satin details", image: `${IMG}/shop-the-look/satin.jpg`, alt: "Rolled burgundy satin fabric", href: "/collections/all", rotate: -3 },
        { label: "Ribbon heels", image: `${IMG}/shop-the-look/ribbons.jpg`, alt: "Rose satin ribbon tie heels", href: "/collections/heels", rotate: 2 },
        { label: "Ivory bags", image: `${IMG}/shop-the-look/ivory.jpg`, alt: "Ivory top-handle bag", href: "/collections/bags", rotate: -2 },
        { label: "Black satin", image: `${IMG}/shop-the-look/noir.jpg`, alt: "Black satin evening dress", href: "/collections/dresses", rotate: 3 },
        { label: "Gold hoops", image: `${IMG}/shop-the-look/gold.jpg`, alt: "Gold hoop earrings", href: "/collections/all", rotate: -3 },
      ]
    : [];

  if (!isPreview && items.length === 0) return null;

  return (
    <section className="ig-look-section">
      <div className="ig-look-inner">
        <h2 className="ig-look-heading" data-editor-field={isPreview ? "headline" : undefined}>
          {headline}
        </h2>
        <div className="ig-look-strip" data-editor-repeater={isPreview ? "items" : undefined}>
          {items.map((item: any, idx: number) => (
            <PolaroidTile
              key={`${item.label || idx}-${idx}`}
              image={item.image || `${IMG}/shop-the-look/satin.jpg`}
              alt={item.alt || item.label || ""}
              label={item.label || ""}
              href={item.href || "/collections/all"}
              rotate={Number(item.rotate) || 0}
              caption
              getStoreLink={getStoreLink}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export function ItGirlStorySection({ section }: { section: any }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const headline = section.headline ?? "";
  const body = section.body ?? "";
  const ctaLabel = section.ctaLabel ?? "";
  const ctaHref = section.ctaHref || "/";
  const image = section.image || `${IMG}/story/dressing-room.jpg`;
  const alt = section.alt || "Two friends laughing while browsing satin dresses in a dressing room";
  const rotate = clampTilt(section.rotate ?? 3);

  if (!isPreview && !body && !ctaLabel) return null;

  return (
    <section className="ig-story-section">
      <div className="ig-story-inner">
        <div className="ig-story-copy">
          <h2 className="ig-story-heading" data-editor-field={isPreview ? "headline" : undefined}>
            {headline}
          </h2>
          <p className="ig-story-body" data-editor-field={isPreview ? "body" : undefined}>
            {body}
          </p>
          {ctaLabel && (
            <Link
              href={safeHref(ctaHref, getStoreLink)}
              className="ig-btn ig-btn-outline"
              data-editor-field={isPreview ? "ctaLabel" : undefined}
            >
              {ctaLabel}
            </Link>
          )}
        </div>
        <div className="ig-story-media">
          <PolaroidTile
            image={image}
            alt={alt}
            rotate={rotate}
            caption={false}
            getStoreLink={getStoreLink}
          />
        </div>
      </div>
    </section>
  );
}
