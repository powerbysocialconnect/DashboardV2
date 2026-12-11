"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { ProductCard, type CardStyle } from "./ProductCard";
import { Icon, Wordmark, cssVars, list, pickProducts, str, useBkHref } from "./shared";

type S = Record<string, any>;

/* H1 */
function HeroWordmark({ s }: { s: S }) {
  const tilt = Number(s.tilt) || 0;
  const offsetY = Number(s.offsetY) || 0;
  return (
    <section className="bk-hero" style={cssVars({ "--bk-wordmark": s.textColor })}>
      <h1>
        <Wordmark text={str(s.text)} />
      </h1>
      {s.image ? (
        <img
          className="bk-hero-image"
          style={cssVars({ "--tilt": `${tilt}deg`, "--offset-y": `${offsetY}px` })}
          src={str(s.image)}
          alt={str(s.imageAlt)}
        />
      ) : null}
    </section>
  );
}

/* H2 */
function CategoryCircles({ s }: { s: S }) {
  const href = useBkHref();
  return (
    <section className="bk-container bk-category-strip" aria-label={str(s.ariaLabel) || undefined}>
      {list(s.items).map((item, i) => (
        <a key={`${item.label}-${i}`} href={href(item.url)}>
          {item.image ? <img src={str(item.image)} alt="" /> : <span className="bk-circle-empty" />}
          <span>{str(item.label)}</span>
        </a>
      ))}
    </section>
  );
}

/* H3 */
function BrandStrip({ s }: { s: S }) {
  const href = useBkHref();
  return (
    <section
      id={str(s.anchorId) || undefined}
      className="bk-container bk-brand-strip"
      aria-label={str(s.ariaLabel) || undefined}
      style={cssVars({ "--bk-brand-border": s.borderColor })}
    >
      {list(s.items).map((item, i) => (
        <a key={`${item.text}-${i}`} className={`bk-brand-${str(item.style, "display")}`} href={href(item.url)}>
          {item.logo ? <img src={str(item.logo)} alt={str(item.text)} /> : str(item.text)}
        </a>
      ))}
    </section>
  );
}

/* H4/H5/H7/H9 and P5: product shelf */
export function ProductShelf({ s, exclude }: { s: S; exclude?: string }) {
  const { products } = useStorefront();
  const href = useBkHref();
  const items = useMemo(() => {
    const pool = exclude ? products.filter((p: any) => p.id !== exclude) : products;
    const offset = exclude && products.findIndex((p: any) => p.id === exclude) < Number(s.offset) ? Number(s.offset) - 1 : s.offset;
    return pickProducts(pool, {
      source: s.source,
      categoryId: s.categoryId,
      productIds: s.productIds,
      offset,
      limit: s.limit,
    });
  }, [products, exclude, s.source, s.categoryId, s.productIds, s.offset, s.limit]);
  if (items.length === 0) return null;
  const style = (["dots", "sizes", "plain"].includes(s.cardStyle) ? s.cardStyle : "plain") as CardStyle;
  return (
    <section id={str(s.anchorId) || undefined} className={`bk-shelf bk-container${s.large ? " bk-shelf-large" : ""}`}>
      <div className="bk-section-head">
        <h2>{str(s.title)}</h2>
        <a className="bk-icon-button" href={href(s.viewAllUrl)} aria-label={str(s.viewAllLabel) || undefined}>
          <Icon name="right" />
        </a>
      </div>
      <div className="bk-product-grid">
        {items.map((p: any) => (
          <ProductCard key={p.id} product={p} cardStyle={style} />
        ))}
      </div>
    </section>
  );
}

/* H6 */
function secondsLeft(item: S, startedAt: number, now: number): number {
  const endsAt = str(item.endsAt).trim();
  if (endsAt) {
    const end = Date.parse(endsAt);
    if (!Number.isNaN(end)) return Math.max(0, Math.floor((end - now) / 1000));
  }
  const [h, m, sec] = str(item.time, "00:00:00").split(":").map((n) => Number(n) || 0);
  const total = (Number(item.days) || 0) * 86400 + h * 3600 + m * 60 + sec;
  return Math.max(0, total - Math.floor((now - startedAt) / 1000));
}

function hms(t: number): string {
  return [Math.floor((t % 86400) / 3600), Math.floor((t % 3600) / 60), t % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

function CountdownBanners({ s }: { s: S }) {
  const href = useBkHref();
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <section id={str(s.anchorId) || undefined} className="bk-container bk-sale" aria-label={str(s.ariaLabel) || undefined}>
      {list(s.items).map((item, i) => {
        const left = secondsLeft(item, startedAt, now);
        return (
          <a key={i} className="bk-sale-card" href={href(item.url)}>
            <figure>
              {item.image ? <img src={str(item.image)} alt={str(item.imageAlt)} /> : null}
              <figcaption>
                <strong>
                  <span>{Math.floor(left / 86400)}</span> {str(s.daysLabel)}
                </strong>{" "}
                <span className="bk-timer" suppressHydrationWarning>
                  {hms(left)}
                </span>
                <span>{str(s.caption)}</span>
              </figcaption>
            </figure>
          </a>
        );
      })}
    </section>
  );
}

/* H8 */
function WordmarkDivider({ s }: { s: S }) {
  return (
    <div
      className="bk-container bk-division"
      aria-hidden="true"
      style={cssVars({ "--bk-division-bg": s.bgColor, "--bk-wordmark": s.textColor })}
    >
      <Wordmark text={str(s.text)} />
    </div>
  );
}

/* H10 */
function ButtonCta({ s }: { s: S }) {
  const href = useBkHref();
  return (
    <a className="bk-catalog" data-style={str(s.style, "outline-pill")} href={href(s.url)}>
      {str(s.label)} <Icon name="right" />
    </a>
  );
}

/**
 * Theme-owned section renderer. Returns `undefined` for types the shared
 * SectionRenderer should handle, `null` for sections drawn elsewhere
 * (header group, product page, bag, card settings).
 */
export function renderBkSection(section: S): React.ReactNode | undefined {
  switch (section?.type) {
    case "bk_hero_wordmark":
      return <HeroWordmark s={section} />;
    case "bk_category_circles":
      return <CategoryCircles s={section} />;
    case "bk_brand_strip":
      return <BrandStrip s={section} />;
    case "bk_product_shelf":
      return <ProductShelf s={section} />;
    case "bk_countdown_banners":
      return <CountdownBanners s={section} />;
    case "bk_wordmark_divider":
      return <WordmarkDivider s={section} />;
    case "bk_button_cta":
      return <ButtonCta s={section} />;
    case "bk_utility_bar":
    case "bk_category_nav":
    case "bk_product_card":
    case "bk_breadcrumb":
    case "bk_product_main":
    case "bk_product_accordions":
    case "bk_sticky_buy_bar":
    case "bk_pairings":
    case "bk_cart_drawer":
    case "header":
    case "footer":
    case "announcement_bar":
      return null;
    default:
      return undefined;
  }
}
