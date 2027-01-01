"use client";

/** The home page blocks. */
import React, { useState } from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useNewsletterSignup } from "@/components/themes/shared/useNewsletterSignup";
import { editable, list, str, useKitSection, type KitSection } from "@/components/themes/shop-kit/shared";
import { pickProducts } from "@/components/themes/shelike-kit/pick";
import { resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import { buildProductGallery, getCardPrice } from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { Arrow, FeatureIcon, Minus, Plus, StripIcon, Zoom } from "./icons";
import Lightbox from "./Lightbox";
import ProductCard from "./ProductCard";
import { cartLine, needsChoice, soldOut, SwipeRow, useAddToCart, useBrandText, usePageHref } from "./shared";

type Props = { s: KitSection };

function useEdit() {
  const { isPreview } = useStorefront();
  return (key: string) => editable(isPreview, key);
}

function Button({ s, className = "" }: { s: KitSection; className?: string }) {
  const pageHref = usePageHref();
  const edit = useEdit();
  const href = pageHref(s.buttonLink);
  const label = str(s.buttonLabel).trim();
  return label && href ? (
    <Link className={`cs-btn ${className}`} href={href}>
      <span {...edit("buttonLabel")}>{label}</span>
    </Link>
  ) : null;
}

function Hero({ s }: Props) {
  const edit = useEdit();
  const position = str(s.position, "center");
  return (
    <section className={`cs-hero is-${position}`}>
      {str(s.image) ? (
        <picture>
          {str(s.mobileImage) ? <source media="(max-width: 989px)" srcSet={str(s.mobileImage)} /> : null}
          <img src={str(s.image)} alt={str(s.imageAlt)} fetchPriority="high" />
        </picture>
      ) : null}
      <div className="cs-hero-words">
        <h1 {...edit("heading")}>{str(s.heading)}</h1>
        <Button s={s} className="cs-btn-light" />
      </div>
    </section>
  );
}

function Strip({ s }: Props) {
  const words = str(s.words).trim();
  if (!words) return null;
  const item = (key: number) => (
    <span key={key}>
      {words}
      <StripIcon name={str(s.icon, "star")} />
    </span>
  );
  const run = Array.from({ length: 10 }, (_, i) => item(i));
  return (
    <div className={`cs-strip${s.type === "crown_strip1" ? " is-large" : ""}`} style={{ "--cs-speed": `${Math.max(10, Number(s.speed) || 34)}s` } as React.CSSProperties}>
      <p className="cs-sr">{words}</p>
      <div className="cs-strip-track" aria-hidden="true">
        <div>{run}</div>
        <div>{run}</div>
      </div>
    </div>
  );
}

function Tiles({ s }: Props) {
  const { categories, products } = useStorefront();
  const getStoreLink = useStoreLink();
  const tiles = list(s.tiles);
  const norm = (v: unknown) => str(v).toLowerCase().replace(/[^a-z0-9]/g, "");
  const items = tiles
    .map((tile) => {
      const category: any = (categories ?? []).find((c: any) => c.id === tile.category) ?? (categories ?? []).find((c: any) => norm(c.name) === norm(tile.label));
      // A category with nothing in it would be an empty page, so the tile leads to all products.
      const filled = category && pickProducts(products ?? [], { source: "category", categoryId: category.id, limit: 1 }).length > 0;
      return {
        label: str(tile.label).trim() || str(category?.name),
        image: str(tile.image) || str(category?.image_url),
        href: getStoreLink(filled ? `/collections/${category.slug || category.id}` : "/collections/all"),
      };
    })
    .filter((t) => t.label || t.image);
  if (!items.length) return null;
  return (
    <section className="cs-tiles-block">
      <div className="cs-wrap">
        <SwipeRow className="cs-tiles">
          {items.map((item, i) => (
            <Link key={i} className="cs-tile" href={item.href}>
              {item.image ? <img src={item.image} alt="" loading="lazy" /> : null}
              {item.label ? <span>{item.label}</span> : null}
            </Link>
          ))}
        </SwipeRow>
      </div>
    </section>
  );
}

function BestSellers({ s }: Props) {
  const { products } = useStorefront();
  const edit = useEdit();
  const shown = pickProducts(products ?? [], { source: s.source, categoryId: s.categoryId, productIds: s.productIds, limit: s.limit });
  if (!shown.length) return null;
  return (
    <section className="cs-best">
      <header className="cs-head">
        <h2 {...edit("title")}>{str(s.title)}</h2>
        {str(s.sub) ? <p {...edit("sub")}>{str(s.sub)}</p> : null}
      </header>
      <div className="cs-wrap">
        <SwipeRow className="cs-grid4">
          {shown.map((product: any) => (
            <ProductCard key={product.id} product={product} secondPhoto={s.secondPhoto !== false} />
          ))}
        </SwipeRow>
      </div>
    </section>
  );
}

function Split({ s }: Props) {
  const edit = useEdit();
  const brand = useBrandText();
  return (
    <section className={`cs-split${str(s.imageSide) === "right" ? " is-right" : ""}`}>
      <div className="cs-wrap">
        <div className="cs-split-media">{str(s.image) ? <img src={str(s.image)} alt={str(s.imageAlt)} loading="lazy" /> : null}</div>
        <div className="cs-split-words">
          <h2 {...edit("title")}>{brand(s.title)}</h2>
          <p {...edit("text")}>{brand(s.text)}</p>
          <Button s={s} className="cs-btn-outline" />
        </div>
      </div>
    </section>
  );
}

function Values({ s }: Props) {
  const items = list(s.items).filter((i) => str(i.title) || str(i.text));
  if (!items.length) return null;
  return (
    <section className="cs-values-block">
      <div className="cs-wrap">
        <SwipeRow className="cs-values">
          {items.map((item, i) => (
            <div key={i}>
              <span className="cs-values-icon">{str(item.image) ? <img src={str(item.image)} alt="" /> : <FeatureIcon name={str(item.icon, "stars")} />}</span>
              <h2>{str(item.title)}</h2>
              <p>{str(item.text)}</p>
            </div>
          ))}
        </SwipeRow>
      </div>
    </section>
  );
}

function Collage({ s }: Props) {
  const edit = useEdit();
  const photos = [
    [str(s.image1), str(s.alt1)],
    [str(s.image2), str(s.alt2)],
    [str(s.image3), str(s.alt3)],
  ];
  const at = Math.min(4, Math.max(1, Number(s.cardPosition) || 3));
  return (
    <section className="cs-collage">
      <div className="cs-wrap">
        {photos.map(([src, alt], i) => (
          <div key={i} className="cs-collage-photo" style={{ "--cs-order": i + 1 >= at ? i + 2 : i + 1 } as React.CSSProperties}>
            {src ? <img src={src} alt={alt} loading="lazy" /> : null}
          </div>
        ))}
        <div className="cs-collage-card" style={{ "--cs-order": at } as React.CSSProperties}>
          <h2 {...edit("title")}>{str(s.title)}</h2>
          <p {...edit("text")}>{str(s.text)}</p>
          <Button s={s} className="cs-btn-outline" />
        </div>
      </div>
    </section>
  );
}

function Statement({ s }: Props) {
  const edit = useEdit();
  const brand = useBrandText();
  return (
    <section className="cs-statement">
      <h2 {...edit("title")}>{brand(s.title)}</h2>
      <p {...edit("text")}>{brand(s.text)}</p>
    </section>
  );
}

function Featured({ s }: Props) {
  const { products, currency } = useStorefront();
  const getStoreLink = useStoreLink();
  const edit = useEdit();
  const add = useAddToCart();
  const words = useKitSection("product_page");
  const [quantity, setQuantity] = useState(1);
  const [zoomed, setZoomed] = useState(false);
  const product: any = (products ?? []).find((p: any) => p.id === s.productId) ?? (products ?? [])[0];
  if (!product) return null;
  const image = buildProductGallery(product, null).filter(Boolean)[0];
  const href = getStoreLink(productPath(product));
  const variant = product.product_variants?.length === 1 ? product.product_variants[0] : null;
  const choose = needsChoice(product);
  const gone = soldOut(product);
  return (
    <section className="cs-featured">
      <div className="cs-wrap">
        <div className="cs-featured-media">
          <Link href={href}>{image ? <img src={image} alt={product.name} loading="lazy" /> : null}</Link>
          {image ? <button type="button" className="cs-zoom" aria-label={str(words.zoomLabel)} onClick={() => setZoomed(true)}><Zoom /></button> : null}
        </div>
        <div className="cs-featured-info">
          <h2><Link href={href}>{product.name}</Link></h2>
          <p className="cs-price">{formatPrice(getCardPrice(product).price, currency)}</p>
          {!choose && !gone ? (
            <>
              <p className="cs-label" {...edit("quantityLabel")}>{str(s.quantityLabel)}</p>
              <div className="cs-step">
                <button type="button" aria-label={str(words.decreaseLabel)} disabled={quantity <= 1} onClick={() => setQuantity((q) => q - 1)}><Minus /></button>
                <output>{quantity}</output>
                <button type="button" aria-label={str(words.increaseLabel)} disabled={quantity >= 99} onClick={() => setQuantity((q) => q + 1)}><Plus /></button>
              </div>
            </>
          ) : null}
          <div className="cs-featured-actions">
            {choose || gone ? null : (
              <button type="button" className="cs-btn cs-btn-outline" onClick={() => add(cartLine(product, variant, quantity))}>
                <span {...edit("buttonLabel")}>{str(s.buttonLabel)}</span>
              </button>
            )}
            <Link className="cs-link cs-link-arrow" href={href}>
              <span {...edit("viewLabel")}>{str(s.viewLabel)}</span>
              <Arrow />
            </Link>
          </div>
        </div>
      </div>
      {zoomed && image ? <Lightbox images={[image]} at={0} name={product.name} words={words} onClose={() => setZoomed(false)} /> : null}
    </section>
  );
}

function Banner({ s }: Props) {
  const edit = useEdit();
  const darkness = Math.min(70, Math.max(0, Number(s.darkness ?? 30)));
  return (
    <section className="cs-banner">
      {str(s.image) ? (
        <picture>
          {str(s.mobileImage) ? <source media="(max-width: 989px)" srcSet={str(s.mobileImage)} /> : null}
          <img src={str(s.image)} alt={str(s.imageAlt)} loading="lazy" />
        </picture>
      ) : null}
      <span className="cs-banner-shade" style={{ opacity: darkness / 100 }} />
      <div className="cs-banner-words">
        <h2 {...edit("title")}>{str(s.title)}</h2>
        <p {...edit("line")}>{str(s.line)}</p>
        <Button s={s} className="cs-btn-ghost" />
      </div>
    </section>
  );
}

function Blog({ s }: Props) {
  const { posts, isPreview, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  const edit = useEdit();
  const limit = Math.min(6, Math.max(1, Number(s.limit) || 3));
  // The blog belongs to the plans that include it.
  const blogOn = (settings as { blogOnPlan?: boolean } | undefined)?.blogOnPlan ?? Boolean(isPreview);
  const real = (blogOn ? posts ?? [] : []).slice(0, limit).map((p: any) => ({
    image: str(p.coverUrl),
    title: str(p.title),
    text: str(p.summary),
    href: getStoreLink(`/blog/${p.slug}`),
  }));
  // Sample posts are for the preview only: a live shop shows its own, or nothing.
  const cards = real.length ? real : isPreview && blogOn ? list(s.samples).slice(0, limit).map((p) => ({ image: str(p.image), title: str(p.title), text: str(p.text), href: "" })) : [];
  if (!cards.length) return null;
  return (
    <section className="cs-blog">
      <header className="cs-head">
        <h2 {...edit("title")}>{str(s.title)}</h2>
      </header>
      <div className="cs-wrap">
        <SwipeRow className="cs-posts">
          {cards.map((card, i) => {
            const body = (
              <>
                <span className="cs-post-media">{card.image ? <img src={card.image} alt="" loading="lazy" /> : null}</span>
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </>
            );
            return card.href ? (
              <Link key={i} className="cs-post" href={card.href}>{body}</Link>
            ) : (
              <article key={i} className="cs-post">{body}</article>
            );
          })}
        </SwipeRow>
      </div>
    </section>
  );
}

function Newsletter({ s }: Props) {
  const { store, subdomain, isPreview, settings } = useStorefront();
  const edit = useEdit();
  const config = resolveNewsletterFormConfig(settings, Boolean(isPreview));
  const signup = useNewsletterSignup({
    storeId: store?.id,
    subdomain,
    isPreview,
    action: config?.action,
    fieldName: config?.fieldName,
    invalidEmailMessage: str(s.invalidText),
  });
  return (
    <section className="cs-news">
      <h2 {...edit("title")}>{str(s.title)}</h2>
      <p {...edit("sub")}>{str(s.sub)}</p>
      <form noValidate onSubmit={signup.handleSubmit}>
        <input {...signup.honeypotProps} />
        <input type="email" value={signup.email} onChange={(e) => signup.setEmail(e.target.value)} placeholder={str(s.placeholder)} aria-label={str(s.placeholder)} autoComplete="email" />
        <button type="submit" aria-label={str(s.buttonLabel)} disabled={signup.submitting}>
          <Arrow />
        </button>
      </form>
      {str(s.consentText).trim() ? <p className="cs-consent">{str(s.consentText)}</p> : null}
      {signup.message || signup.status === "success" ? (
        <p className="cs-msg" role="status">{signup.status === "success" ? str(s.successText) : signup.message}</p>
      ) : null}
    </section>
  );
}

function Instagram({ s }: Props) {
  const edit = useEdit();
  const pageHref = usePageHref();
  const photos = list(s.photos).filter((p) => str(p.image)).slice(0, 6);
  if (!photos.length) return null;
  return (
    <section className="cs-insta">
      <header className="cs-head">
        <h2 {...edit("title")}>{str(s.title)}</h2>
      </header>
      <div className="cs-wrap">
        <SwipeRow className="cs-photos">
          {photos.map((photo, i) => {
            const href = pageHref(photo.link);
            const img = <img src={str(photo.image)} alt={str(photo.alt)} loading="lazy" />;
            return href ? (
              <a key={i} href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">{img}</a>
            ) : (
              <span key={i}>{img}</span>
            );
          })}
        </SwipeRow>
      </div>
    </section>
  );
}

export function renderCrownSection(section: KitSection) {
  const key = section.id || section.type;
  const s = section as Props["s"];
  switch (str(section.type)) {
    case "crown_hero":
      return <Hero key={key} s={s} />;
    case "crown_strip1":
    case "crown_strip2":
    case "crown_strip3":
      return <Strip key={key} s={s} />;
    case "crown_tiles":
      return <Tiles key={key} s={s} />;
    case "crown_bestsellers":
      return <BestSellers key={key} s={s} />;
    case "crown_split":
      return <Split key={key} s={s} />;
    case "crown_values":
      return <Values key={key} s={s} />;
    case "crown_collage":
      return <Collage key={key} s={s} />;
    case "crown_statement":
      return <Statement key={key} s={s} />;
    case "crown_featured":
      return <Featured key={key} s={s} />;
    case "crown_banner":
      return <Banner key={key} s={s} />;
    case "crown_blog":
      return <Blog key={key} s={s} />;
    case "crown_newsletter":
      return <Newsletter key={key} s={s} />;
    case "crown_instagram":
      return <Instagram key={key} s={s} />;
    // Words only, or drawn on another page by that page's own view.
    case "search_overlay":
    case "product_cards":
    case "collection_page":
    case "wishlist_words":
    case "crown_points":
    case "crown_goodtoknow":
    case "crown_added":
      return null;
    default:
      return null;
  }
}
