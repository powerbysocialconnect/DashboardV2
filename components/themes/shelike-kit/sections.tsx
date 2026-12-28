"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { editable, list, str, useKitSection, type KitSection } from "@/components/themes/shop-kit/shared";
import { categoryHref, resolveCategoryTiles } from "@/lib/themes/catalogPicker";
import { resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import {
  DEFAULT_NEWSLETTER_CONSENT,
  useNewsletterSignup,
} from "@/components/themes/shared/useNewsletterSignup";
import { usePageHref } from "./links";
import { Icon } from "./icons";
import ProductCard from "./ProductCard";
import { pickProducts } from "./pick";

function Hero({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const pageHref = usePageHref();
  const image = str(s.image);
  const phone = str(s.mobileImage) || image;
  const href = pageHref(s.buttonLink);
  const label = str(s.buttonLabel);
  return (
    <section className="hero" aria-label={str(s.ariaLabel, "Featured")}>
      {image ? (
        <picture>
          {phone ? <source media="(max-width:900px)" srcSet={phone} /> : null}
          <img className="hero__img" src={image} alt={str(s.imageAlt)} fetchPriority="high" />
        </picture>
      ) : null}
      <div className="hero__txt">
        {str(s.monogram) ? (
          <span className="hero__mono" aria-hidden="true" {...editable(isPreview, "monogram")}>
            {str(s.monogram)}
          </span>
        ) : null}
        {str(s.line1) || str(s.line2) ? (
          <h1 style={{ display: "contents" }}>
            <span className="hero__l1" {...editable(isPreview, "line1")}>{str(s.line1)}</span>
            <span className="hero__l2" {...editable(isPreview, "line2")}>{str(s.line2)}</span>
          </h1>
        ) : null}
        {str(s.sub) ? <span className="hero__sub" {...editable(isPreview, "sub")}>{str(s.sub)}</span> : null}
        {href && label ? (
          <Link className="hero__btn" href={href}>
            <span {...editable(isPreview, "buttonLabel")}>{label}</span>
          </Link>
        ) : null}
        {str(s.script) ? <span className="hero__script" {...editable(isPreview, "script")}>{str(s.script)}</span> : null}
      </div>
    </section>
  );
}

/** One row of four products with a title and a "View all" link. */
function CollectionRow({ s }: { s: KitSection }) {
  const { products, categories = [], isPreview } = useStorefront();
  const pageHref = usePageHref();
  const shown = pickProducts(products, s);
  if (shown.length === 0) return null;
  const category = str(s.source) === "category" ? categories.find((c: any) => c.id === str(s.categoryId)) : null;
  const viewAll = pageHref(str(s.viewAllUrl).trim() || (category ? categoryHref(category) : "/collections/all"));
  const anchor = str(s.anchorId).replace(/^#/, "").trim();
  const id = anchor || undefined;
  return (
    <section className="col" id={id} aria-labelledby={id ? `t-${id}` : undefined}>
      <div className="col__h">
        {str(s.title) ? (
          <h2 className="col__t" id={id ? `t-${id}` : undefined} {...editable(isPreview, "title")}>
            {str(s.title)}
          </h2>
        ) : (
          <span />
        )}
      </div>
      {viewAll && str(s.viewAllLabel) ? (
        <Link className="col__va" href={viewAll}>
          <span {...editable(isPreview, "viewAllLabel")}>{str(s.viewAllLabel)}</span>
        </Link>
      ) : null}
      <div className="grid4">
        {shown.map((product: any) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}

function Promo({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const pageHref = usePageHref();
  const image = str(s.image);
  const phone = str(s.mobileImage) || image;
  const href = pageHref(s.buttonLink);
  const label = str(s.buttonLabel);
  if (!image && !str(s.line1) && !str(s.line2)) return null;
  return (
    <section className="promo" aria-label={str(s.ariaLabel, "Promotion")}>
      {image ? (
        <picture>
          {phone ? <source media="(max-width:900px)" srcSet={phone} /> : null}
          <img className="promo__img" src={image} alt={str(s.imageAlt)} loading="lazy" />
        </picture>
      ) : null}
      <div className="promo__txt">
        {str(s.script) ? <span className="promo__script" {...editable(isPreview, "script")}>{str(s.script)}</span> : null}
        {str(s.line1) ? <span className="promo__l1" {...editable(isPreview, "line1")}>{str(s.line1)}</span> : null}
        {str(s.line2) ? <span className="promo__l2" {...editable(isPreview, "line2")}>{str(s.line2)}</span> : null}
        {str(s.sub) ? <span className="promo__sub" {...editable(isPreview, "sub")}>{str(s.sub)}</span> : null}
        {href && label ? (
          <Link className="promo__btn" href={href}>
            <span {...editable(isPreview, "buttonLabel")}>{label}</span>
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function Ticker({ s }: { s: KitSection }) {
  const [paused, setPaused] = useState(false);
  const rows = list(s.items).map((row) => str(row.text).trim()).filter(Boolean);
  if (rows.length === 0) return null;
  const accent = Number(s.accentItem);
  const seconds = Math.min(Math.max(Number(s.seconds) || 30, 10), 120);
  const items = rows.map((text, i) => (
    <div key={i} className={i === accent - 1 ? "tick__it acc" : "tick__it"}>
      {text}
    </div>
  ));
  const group = (hidden: boolean) => (
    <div className="tick__grp" aria-hidden={hidden || undefined}>
      {items}
      {items.map((item) => React.cloneElement(item, { key: `b${item.key}` }))}
      {items.map((item) => React.cloneElement(item, { key: `c${item.key}` }))}
    </div>
  );
  return (
    <div className={paused ? "tick paused" : "tick"} aria-label={str(s.ariaLabel, "Store news")} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="tick__track" style={{ animationDuration: `${seconds}s` }}>
        {group(false)}
        {group(true)}
      </div>
    </div>
  );
}

function autoCategoryTiles(categories: any[], products: any[]): { title: string; image: string; link: string }[] {
  return categories
    .filter((c) => c?.slug && c?.name && c.is_active !== false)
    .map((c) => {
      const mine = products.filter((p) => String(p?.category_id) === String(c.id) || (p?.product_categories || []).some((pc: any) => String(pc?.category_id) === String(c.id)));
      if (mine.length === 0) return null;
      return { title: String(c.name), image: String(c.image_url || mine[0]?.image_url || ""), link: `/collections/${c.slug}` };
    })
    .filter((t): t is { title: string; image: string; link: string } => t !== null)
    .slice(0, 8);
}

function Categories({ s }: { s: KitSection }) {
  const { categories = [], products, isPreview } = useStorefront();
  const tiles = resolveCategoryTiles(
    list(s.tiles).map((t) => ({ categoryId: str(t.categoryId), title: str(t.title), image: str(t.image), link: str(t.link) })),
    categories as any,
    { isPreview: Boolean(isPreview), requireProducts: false, products: products as any }
  );
  const pageHref = usePageHref();
  // No tiles picked: the store's own categories that have products, each with its category photo or its first product's photo.
  const auto = tiles.length === 0 ? autoCategoryTiles(categories as any[], (products || []) as any[]) : [];
  const shownTiles = tiles.length > 0 ? tiles : auto;
  if (shownTiles.length === 0) return null;
  return (
    <section className="cats" aria-labelledby="sl-cats">
      {str(s.title) ? (
        <h2 className="cats__t" id="sl-cats" {...editable(isPreview, "title")}>
          {str(s.title)}
        </h2>
      ) : null}
      <div className="cats__g">
        {shownTiles.map((tile, i) => (
          <Link key={i} className="cat" href={pageHref(tile.link) || "/collections/all"}>
            <div className="cat__img">{tile.image ? <img src={tile.image} alt="" loading="lazy" /> : null}</div>
            <div className="cat__l">
              {tile.title}
              <Icon name="arrow" />
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Newsletter({ s }: { s: KitSection }) {
  const { store, subdomain, isPreview } = useStorefront();
  const form = resolveNewsletterFormConfig(s, Boolean(isPreview));
  const cardWords = useKitSection("product_cards");
  const consentText = str(s.consentText).trim() || DEFAULT_NEWSLETTER_CONSENT;
  const signup = useNewsletterSignup({
    storeId: store?.id ?? null,
    subdomain: subdomain ?? null,
    isPreview: Boolean(isPreview),
    action: form.action,
    fieldName: form.fieldName,
    consentText,
    previewMessage: str(cardWords.signupNote, "Preview only: sign-ups are not saved."),
  });
  const style: React.CSSProperties = {};
  if (str(s.backgroundColor)) style.background = str(s.backgroundColor);
  if (str(s.textColor)) style.color = str(s.textColor);
  return (
    <section className="nl" style={style} aria-label={str(s.heading) || undefined}>
      <div className="nl__l">
        {str(s.heading) ? <h2 className="nl__t" {...editable(isPreview, "heading")}>{str(s.heading)}</h2> : null}
        {str(s.subheading) ? <p className="nl__s" {...editable(isPreview, "subheading")}>{str(s.subheading)}</p> : null}
      </div>
      <div className="nl__r">
        <form className="nl__f" noValidate onSubmit={signup.handleSubmit}>
          <input {...signup.honeypotProps} />
          <input
            type="email"
            name={form.fieldName}
            required
            value={signup.email}
            onChange={(e) => signup.setEmail(e.target.value)}
            placeholder={str(s.placeholder)}
            aria-label={str(s.placeholder) || str(s.heading)}
          />
          {str(s.buttonLabel) ? (
            <button className="btn" type="submit" disabled={signup.submitting}>
              <span {...editable(isPreview, "buttonLabel")}>{str(s.buttonLabel)}</span>
            </button>
          ) : null}
        </form>
        <p className="nl__ok" style={{ opacity: 0.75 }}>{consentText}</p>
        <p className="nl__ok" role="status">{signup.message}</p>
      </div>
    </section>
  );
}

/** She Like's own page blocks; null leaves the block to the shop kit. */
export function renderSheLikeSection(s: KitSection): React.ReactNode {
  switch (s.type) {
    case "shelike_hero":
      return <Hero s={s} />;
    case "shelike_collection":
      return <CollectionRow s={s} />;
    case "shelike_promo":
      return <Promo s={s} />;
    case "shelike_ticker":
      return <Ticker s={s} />;
    case "shelike_categories":
      return <Categories s={s} />;
    case "newsletter":
      return <Newsletter s={s} />;
    // Words for the cards, the shop and the wishlist pages; none is a block of its own.
    case "search_overlay":
    case "product_cards":
    case "collection_page":
    case "wishlist_words":
    default:
      return null;
  }
}
