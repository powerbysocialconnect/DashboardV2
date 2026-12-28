"use client";

import React, { useState } from "react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import Link from "next/link";
import { latestPostsView } from "@/lib/blog/latestPosts";
import { resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import {
  DEFAULT_NEWSLETTER_CONSENT,
  useNewsletterSignup,
} from "@/components/themes/shared/useNewsletterSignup";
import OxCard, { pickProducts } from "./ProductCard";
import { field, Icon, Mark, OxLink, rows, str, useSection } from "./parts";

type Props = { section: Record<string, any> };

export function Hero({ section }: Props) {
  const { isPreview } = useStorefront();
  const phone = str(section.imageMobile);
  return (
    <section className="ox-hero" style={{ "--ox-hero-pos": str(section.imagePosition, "20% 58%") } as React.CSSProperties}>
      {str(section.image) ? (
        <picture {...field(isPreview, "image")}>
          {phone ? <source media="(max-width: 767px)" srcSet={phone} /> : null}
          <img src={str(section.image)} alt={str(section.imageAlt)} fetchPriority="high" />
        </picture>
      ) : null}
      <div className="ox-hero__copy">
        {str(section.eyebrow) ? <p className="ox-hero__eyebrow" {...field(isPreview, "eyebrow")}>{str(section.eyebrow)}</p> : null}
        {str(section.heading) ? <h1 className="ox-display ox-hero__title" {...field(isPreview, "heading")}>{str(section.heading)}</h1> : null}
        {str(section.buttonLabel) ? (
          <OxLink className="ox-btn" href={str(section.buttonUrl, "/collections/all")}>
            <span {...field(isPreview, "buttonLabel")}>{str(section.buttonLabel)}</span>
          </OxLink>
        ) : null}
      </div>
    </section>
  );
}

export function Strip({ section }: Props) {
  const { isPreview } = useStorefront();
  const message = str(section.text).trim();
  if (!message && !isPreview) return null;
  const moving = section.animate !== false;
  const seconds = Math.max(10, Number(section.speed) || 60);
  const track = (
    <span className={moving ? "ox-strip__track" : "ox-strip__track is-still"} style={moving ? { animationDuration: `${seconds}s` } : undefined}>
      {Array.from({ length: moving ? 16 : 1 }, (_, i) => (
        <span key={i} className="ox-strip__item" aria-hidden={i > 0 || undefined} {...(i === 0 ? field(isPreview, "text") : {})}>
          {message}
        </span>
      ))}
    </span>
  );
  return str(section.url) ? (
    <OxLink className="ox-strip" href={str(section.url)}>
      {track}
    </OxLink>
  ) : (
    <div className="ox-strip">{track}</div>
  );
}

type Tile = {
  categoryId?: string;
  title?: string;
  buttonLabel?: string;
  label?: string;
  style?: string;
  image?: string;
  url?: string;
};

// Plain names for the whole shop, so spare tiles do not all repeat the same words.
const WHOLE_SHOP_NAMES = ["Shop all", "All hair", "The collection"];

/** On a live store, untouched sample tiles open the store's own categories, then the whole shop. */
function liveTiles(tiles: Tile[], categories: any[], products: any[]): Tile[] {
  const isSample = (t: Tile) =>
    !str(t.categoryId) && str(t.title) === "Shop all" && str(t.label) === "Shop all" && str(t.url) === "/collections/all";
  // One "Shop all" tile can be the owner's own; several together are the untouched samples.
  if (tiles.filter(isSample).length < 2) return tiles;
  const used = new Set(tiles.map((t) => str(t.categoryId)).filter(Boolean));
  const spare = categories.filter(
    (c) => !used.has(String(c.id)) && products.some((p) => String(p.category_id) === String(c.id))
  );
  let wholeShop = 0;
  return tiles.map((t) => {
    if (!isSample(t)) return t;
    const own = spare.shift();
    if (own) return { ...t, title: own.name, label: own.name, url: `/collections/${own.slug}` };
    const name = WHOLE_SHOP_NAMES[wholeShop++ % WHOLE_SHOP_NAMES.length];
    return { ...t, title: name, label: name };
  });
}

export function Tiles({ section }: Props) {
  const { categories = [], products = [], isPreview } = useStorefront();
  const items = rows<Tile>(section.items);
  const tiles = (isPreview ? items : liveTiles(items, categories, products)).map((tile) => {
    const id = str(tile.categoryId);
    const category: any = id ? categories.find((c: any) => String(c.id) === id) : null;
    // A live store does not link to a category that is gone or has nothing in it.
    if (id && !isPreview && (!category || !products.some((p: any) => String(p.category_id) === id))) return null;
    return {
      ...tile,
      title: str(tile.title) || str(category?.name),
      label: str(tile.label) || str(tile.title) || str(category?.name),
      image: str(tile.image) || str(category?.image_url),
      href: category ? `/collections/${category.slug}` : str(tile.url).trim() || "/collections/all",
    };
  });
  const shown = tiles.filter(Boolean) as (Tile & { href: string })[];
  if (shown.length === 0) return null;
  return (
    <section className="ox-cats">
      <div className="ox-wrap ox-tiles">
        {shown.map((tile, i) => (
          <OxLink
            key={i}
            href={tile.href}
            className={`ox-tile${tile.style === "dark" ? " ox-tile--dark" : ""}${tile.image ? " has-photo" : ""}`}
          >
            <span className="ox-tile__face">
              {tile.image ? <img src={tile.image} alt="" loading="lazy" /> : null}
              <span className="ox-display ox-tile__name">{tile.title}</span>
              <span className="ox-tile__cta">{str(tile.buttonLabel)}</span>
            </span>
            <span className="ox-tile__label">
              {tile.label}
              <Icon name="arrow" />
            </span>
          </OxLink>
        ))}
      </div>
    </section>
  );
}

export function Triptych({ section }: Props) {
  const { isPreview } = useStorefront();
  const photos = [
    { key: "image1", src: str(section.image1), alt: str(section.alt1) },
    { key: "image2", src: str(section.image2), alt: str(section.alt2) },
    { key: "image3", src: str(section.image3), alt: str(section.alt3) },
  ].filter((p) => p.src);
  const heading = str(section.heading);
  if (photos.length === 0 && !heading) return null;
  const title = <h2 className="ox-display ox-band__title" {...field(isPreview, "heading")}>{heading}</h2>;
  return (
    <section>
      {photos.length > 0 ? (
        <div className={`ox-triptych is-${photos.length}`}>
          {photos.map((p) => (
            <img key={p.key} src={p.src} alt={p.alt} loading="lazy" {...field(isPreview, p.key)} />
          ))}
        </div>
      ) : null}
      {heading ? (
        <div className="ox-band">{str(section.headingUrl) ? <OxLink href={str(section.headingUrl)}>{title}</OxLink> : title}</div>
      ) : null}
    </section>
  );
}

export function ProductRow({ section }: Props) {
  const { products = [], isPreview } = useStorefront();
  const shown = pickProducts(products, section);
  const title = str(section.title);
  if (shown.length === 0 && !isPreview) return null;
  return (
    <section className="ox-section ox-section--row">
      <div className="ox-wrap">
        {title ? (
          <div className="ox-section__head">
            <h2 className="ox-display ox-section__title" {...field(isPreview, "title")}>{title}</h2>
          </div>
        ) : null}
        {shown.length === 0 && section.source === "manual" ? (
          <p className="ox-note">The products you chose are not available, so this row is hidden on your live store.</p>
        ) : null}
        <Mark id="onyx_card" label="Product cards">
          <div className="ox-grid">
            {shown.map((product) => (
              <OxCard key={product.id} product={product} />
            ))}
          </div>
        </Mark>
      </div>
    </section>
  );
}

export function Social({ section }: Props) {
  const { isPreview } = useStorefront();
  const handle = str(section.handle);
  const url = str(section.handleUrl);
  // A live store with no account yet keeps the banner, but points at the shop instead of asking for a follow.
  const noAccount = !isPreview && !handle && !url;
  const heading = str(section.heading);
  const title = noAccount && heading === "Follow us" ? "The collection" : heading;
  const inner = (
    <>
      <Icon name="instagram" />
      <span {...field(isPreview, "handle")}>{handle || "Instagram"}</span>
    </>
  );
  return (
    <section className="ox-social">
      {str(section.image) ? <img src={str(section.image)} alt={str(section.imageAlt)} loading="lazy" {...field(isPreview, "image")} /> : null}
      <div className="ox-social__copy">
        <h2 className="ox-display ox-social__title" {...field(isPreview, "heading")}>{title}</h2>
        {str(section.subtext) ? <p className="ox-social__sub" {...field(isPreview, "subtext")}>{str(section.subtext)}</p> : null}
        {handle || url ? (
          url ? (
            <OxLink className="ox-social__handle" href={url}>{inner}</OxLink>
          ) : (
            <p className="ox-social__handle">{inner}</p>
          )
        ) : noAccount ? (
          <OxLink className="ox-social__handle" href="/collections/all">Shop all</OxLink>
        ) : null}
      </div>
    </section>
  );
}

export function LatestPosts({ section }: Props) {
  const { posts = [], store, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const view = latestPostsView({
    posts,
    setting: section.limit,
    order: section.order,
    chosen: section.chosen,
    planName: store?.current_plan_name,
    isPreview: Boolean(isPreview),
    themeCode: "onyx-row",
    sampleKind: "store",
  });
  // The demo has no blog row; the editor of a store whose plan has a blog shows it.
  if (!view.show || (isPreview && !store?.current_plan_name)) return null;
  return (
    <section className="ox-section">
      <div className="ox-wrap">
        <div className="ox-section__head">
          <h2 className="ox-display ox-section__title" {...field(isPreview, "title")}>{str(section.title, "Latest posts")}</h2>
          {str(section.linkLabel) ? (
            <Link className="ox-section__link" href={getStoreLink("/blog")}>
              <span {...field(isPreview, "linkLabel")}>{str(section.linkLabel)}</span>
            </Link>
          ) : null}
        </div>
        {view.note && !store?.isShowcase ? <p className="ox-note">{view.note}</p> : null}
        <div className="ox-posts">
          {view.posts.map((post) => (
            <Link key={post.id} className="ox-post" href={getStoreLink(`/blog/${post.slug}`)}>
              <span className="ox-card__media">
                {post.coverUrl ? <img src={post.coverUrl} alt={post.coverAlt || ""} loading="lazy" /> : null}
              </span>
              <h3 className="ox-display">{post.title}</h3>
              {post.summary ? <p>{post.summary}</p> : null}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Mailing({ section }: Props) {
  const { store, subdomain, isPreview } = useStorefront();
  const form = resolveNewsletterFormConfig(
    { newsletterAction: section.newsletterAction, newsletterFieldName: section.newsletterFieldName },
    Boolean(isPreview)
  );
  const emailLabel = str(section.emailLabel, "Email address");
  const consentText = str(section.consentText, DEFAULT_NEWSLETTER_CONSENT);
  const signup = useNewsletterSignup({
    storeId: store?.id ?? null,
    subdomain: subdomain ?? null,
    isPreview: Boolean(isPreview),
    action: form.action,
    fieldName: form.fieldName,
    consentText,
    invalidEmailMessage: str(section.errorText, "Please enter a valid email address."),
  });

  return (
    <section className="ox-mailing">
      {str(section.eyebrow) ? <p className="ox-mailing__eyebrow" {...field(isPreview, "eyebrow")}>{str(section.eyebrow)}</p> : null}
      <h2 className="ox-display ox-mailing__title" {...field(isPreview, "heading")}>{str(section.heading)}</h2>
      <form noValidate onSubmit={signup.handleSubmit}>
        <input {...signup.honeypotProps} />
        <input
          className="bg-transparent"
          type="email"
          name={form.fieldName}
          aria-label={emailLabel}
          placeholder={emailLabel}
          autoComplete="email"
          value={signup.email}
          onChange={(e) => signup.setEmail(e.target.value)}
        />
        <button type="submit" disabled={signup.submitting} aria-label={str(section.buttonLabel, "Sign up")}>
          <Icon name="arrow" />
        </button>
      </form>
      <p className="ox-mailing__note" style={{ opacity: 0.75 }}>{consentText}</p>
      <p className="ox-mailing__note" role="status">{signup.message}</p>
    </section>
  );
}

/** The bag's words, so the empty drawer can open its own settings in the editor. */
export function useBagWords() {
  const bag = useSection("onyx_bag");
  return {
    emptyTitle: str(bag.emptyTitle, "Your bag is empty"),
    emptyButton: str(bag.emptyButton, "Continue shopping"),
  };
}
