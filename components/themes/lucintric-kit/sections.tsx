"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { sliderProducts } from "@/components/themes/shop-kit/sections";
import { editable, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice, getProductCardImageSrc } from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { usePageHref } from "./links";
import { formatPrice } from "@/lib/currency";

/** The outlined or light button with its arrow; nothing without words and a link. */
export function ArrowLink({ href, label, field, className }: { href: string; label: string; field: string; className?: string }) {
  const { isPreview } = useStorefront();
  if (!href || !label) return null;
  return (
    <Link href={href} className={className ? `lc-btn ${className}` : "lc-btn"}>
      <span {...editable(isPreview, field)}>{label}</span>
      <ArrowUpRight aria-hidden="true" />
    </Link>
  );
}

/** The sample photos are dark behind the words; an owner's photo may be bright and needs a stronger shade. */
const isOwnPhoto = (src: string) => src !== "" && !src.includes("/themes/lucintric/");

function Hero({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const pageHref = usePageHref();
  const image = str(s.image);
  const phone = str(s.mobileImage);
  const focus = { "--lc-focus": str(s.focus, "center top"), "--lc-focus-phone": str(s.mobileFocus, "80% top") } as React.CSSProperties;
  return (
    <section
      className="lc-hero"
      style={focus}
      data-own-photo={isOwnPhoto(image || phone) || undefined}
      data-own-photo-phone={isOwnPhoto(phone || image) || undefined}
    >
      {image || phone ? (
        <picture>
          {phone ? <source media="(max-width: 680px)" srcSet={phone} /> : null}
          <img src={image || phone} alt={str(s.imageAlt)} fetchPriority="high" />
        </picture>
      ) : null}
      <div className="lc-wrap lc-hero-inner">
        <div className="lc-hero-copy">
          {str(s.heading) ? <h1 {...editable(isPreview, "heading")}>{str(s.heading)}</h1> : null}
          {str(s.text) ? <p {...editable(isPreview, "text")}>{str(s.text)}</p> : null}
          <ArrowLink href={pageHref(s.link)} label={str(s.buttonLabel)} field="buttonLabel" className="lc-btn-light" />
        </div>
      </div>
    </section>
  );
}

/** "Shop the Range": a row of photos, names and prices. */
function Range({ s }: { s: KitSection }) {
  const { products, currency, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const pageHref = usePageHref();
  const shown = sliderProducts(s, products);
  if (shown.length === 0) return null;
  return (
    <section className="lc-range lc-wrap">
      {str(s.heading) ? (
        <h2 className="lc-h2" {...editable(isPreview, "heading")}>
          {str(s.heading)}
        </h2>
      ) : null}
      <div className="lc-range-grid">
        {shown.map((product: any) => (
          <article key={product.id}>
            <Link href={getStoreLink(productPath(product))}>
              <img src={product.range_image || getProductCardImageSrc(product.image_urls ?? product.images)} alt="" loading="lazy" />
              <h3>{product.name}</h3>
              <p>{formatPrice(getCardPrice(product).price, currency)}</p>
            </Link>
          </article>
        ))}
      </div>
      <ArrowLink href={pageHref(s.link)} label={str(s.linkLabel)} field="linkLabel" className="lc-range-more" />
    </section>
  );
}

function Story({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const pageHref = usePageHref();
  return (
    <section className="lc-story lc-wrap">
      {str(s.image) ? (
        <img src={str(s.image)} alt={str(s.imageAlt)} loading="lazy" style={{ objectPosition: str(s.focus, "center") }} />
      ) : null}
      <div className="lc-story-copy">
        {str(s.heading) ? (
          <h2 className="lc-h2" {...editable(isPreview, "heading")}>
            {str(s.heading)}
          </h2>
        ) : null}
        {str(s.text) ? <p {...editable(isPreview, "text")}>{str(s.text)}</p> : null}
        <ArrowLink href={pageHref(s.link)} label={str(s.linkLabel)} field="linkLabel" />
      </div>
    </section>
  );
}

/** Lucintric's own page blocks; null leaves the block to the shop kit. */
export function renderLucintricSection(s: KitSection): React.ReactNode {
  switch (s.type) {
    case "lucintric_hero":
      return <Hero s={s} />;
    case "product_slider":
      return <Range s={s} />;
    case "brand_story":
      return <Story s={s} />;
    // Words for the cards, the shop page and the contact page; none is a block of its own.
    case "product_cards":
    case "collection_page":
    case "contact_words":
    default:
      return null;
  }
}
