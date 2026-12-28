"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowIcon, ChevronIcon, InstagramIcon } from "./icons";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { kitHref, list, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { pairResolvedCategoryTiles, selectLacelleShelfProducts } from "./helpers";
import { resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import {
  DEFAULT_NEWSLETTER_CONSENT,
  useNewsletterSignup,
} from "@/components/themes/shared/useNewsletterSignup";
import { latestPostsView } from "@/lib/blog/latestPosts";
import { safeSocialHref } from "@/lib/social/links";
import { Lockup } from "./Lockup";
import ProductCard from "./ProductCard";

function HeroSection({ section }: { section: KitSection }) {
  const getStoreLink = useStoreLink();
  const ctaLabel = str(section.ctaLabel).trim();
  const ctaHref = kitHref(section.ctaLink, getStoreLink);
  const img = str(section.image).trim();
  const imgMobile = str(section.imageMobile).trim();
  const imgPos = str(section.imagePosition, "auto").trim() || "auto";
  const imgAlt = str(section.imageAlt);
  return (
    <section className="lc-hero">
      <div className="lc-hero-media">
        {img ? (
          <picture>
            {imgMobile ? <source media="(max-width: 767px)" srcSet={imgMobile} /> : null}
            <img
              src={img}
              alt={imgAlt}
              style={imgPos !== "auto" ? { objectPosition: imgPos } : undefined}
            />
          </picture>
        ) : null}
      </div>
      <div className="lc-hero-copy">
        <Lockup
          as="h1"
          variant="hero"
          line1={str(section.headingLine1)}
          script={str(section.headingScript)}
          initial={str(section.headingInitial)}
          caps={str(section.headingCaps)}
        />
        {str(section.subtext).trim() ? <p className="lc-spaced lc-hero-sub">{str(section.subtext)}</p> : null}
        {ctaLabel && ctaHref ? (
          <Link href={ctaHref} className="lc-btn lc-btn-dark lc-hero-btn">
            {ctaLabel}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function MarqueeStripSection({ section }: { section: KitSection }) {
  const getStoreLink = useStoreLink();
  const msg = str(section.text).trim();
  if (!msg) return null;
  const href = kitHref(section.link, getStoreLink);
  const animate = section.animate !== false;
  const speed = Math.max(15, Math.min(120, Number(section.speed ?? 48) || 48));
  const repeats = animate ? Array.from({ length: 12 }, (_, i) => i) : [0];
  const track = (
    <div
      className="lc-strip-track"
      data-animate={animate ? "true" : "false"}
      style={{ ["--lc-marquee-speed" as string]: `${speed}s` }}
    >
      {repeats.map((i) => (
        <span key={i} aria-hidden={i > 0 ? true : undefined}>
          {msg}
        </span>
      ))}
    </div>
  );
  return (
    <div
      className="lc-strip"
      data-pause={section.pauseOnHover !== false ? "true" : "false"}
      data-animate={animate ? "true" : "false"}
    >
      {href ? (
        <Link href={href} style={{ display: "contents" }}>
          {track}
        </Link>
      ) : (
        track
      )}
    </div>
  );
}

// Plain names for the whole shop, so spare tiles do not all repeat the same words.
const WHOLE_SHOP_NAMES = ["Shop all", "All hair", "The collection"];
const SAMPLE_TILE_LINKS = ["/collections/bundles", "/collections/wigs", "/collections/all"];

function CategoryTilesSection({ section }: { section: KitSection }) {
  const { categories = [], products = [], isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  // On a live store, tiles the owner has not changed open the store's own categories, then the whole shop.
  const spare = isPreview ? [] : categories.filter((c: any) => products.some((p: any) => String(p.category_id) === String(c.id)));
  let wholeShop = 0;
  const rawTiles = list(section.tiles).map((tile) => {
    if (isPreview || str(tile.categoryId) || str(tile.title) !== "Shop all" || !SAMPLE_TILE_LINKS.includes(str(tile.link))) return tile;
    const own: any = spare.shift();
    const name = WHOLE_SHOP_NAMES[wholeShop % WHOLE_SHOP_NAMES.length];
    if (!own) wholeShop += 1;
    // Button words, script letter or photo the owner already changed stay theirs.
    const words = str(own?.name) || name;
    return {
      ...tile,
      title: words,
      ctaLabel: str(tile.ctaLabel) === "Shop all" ? words : tile.ctaLabel,
      subtitle: str(tile.subtitle) === "S" ? words.charAt(0).toUpperCase() : tile.subtitle,
      image: (str(tile.image).startsWith("/themes/lacelle/") && str(own?.image_url)) || tile.image,
      link: own ? `/collections/${own.slug}` : "/collections/all",
    };
  });
  const pairedTiles = pairResolvedCategoryTiles(rawTiles, categories, {
    isPreview: Boolean(isPreview),
    products,
  });
  if (pairedTiles.length === 0) return null;

  return (
    <section className="lc-tiles" aria-label="Shop by category">
      {pairedTiles.map(({ tile, raw }, idx) => {
        const href = tile.link ? getStoreLink(tile.link) : getStoreLink("/collections/all");
        const initial = str(tile.subtitle).trim() || (tile.title ? tile.title.charAt(0).toUpperCase() : "");
        const bigWord = tile.title;
        const smallLabel = "ctaLabel" in raw ? str(raw.ctaLabel).trim() : bigWord;
        const alt = str(raw.imageAlt).trim() || smallLabel || bigWord;
        return (
          <Link key={`${tile.title}-${idx}`} href={href} className="lc-tile">
            <span className="lc-tile-media">
              {tile.image ? <img src={tile.image} alt={alt} loading="lazy" decoding="async" /> : null}
              {initial ? (
                <span className="lc-tile-initial" aria-hidden="true">
                  {initial}
                </span>
              ) : null}
              {bigWord ? (
                <span className="lc-tile-word" aria-hidden="true">
                  {bigWord}
                </span>
              ) : null}
            </span>
            {smallLabel ? (
              <span className="lc-tile-link">
                <span>{smallLabel}</span>
                <ArrowIcon size={21} />
              </span>
            ) : null}
            {isPreview && tile.editorNotice ? <span className="lc-editor-note">{tile.editorNotice}</span> : null}
          </Link>
        );
      })}
    </section>
  );
}

function QualityBannerSection({ section }: { section: KitSection }) {
  return (
    <section className="lc-quality">
      <div className="lc-q-img">
        {str(section.leftImage) ? <img src={str(section.leftImage)} alt={str(section.leftAlt)} loading="lazy" /> : null}
      </div>
      <div className="lc-q-mid">
        <Lockup
          variant="feel"
          line1={str(section.headingLine1)}
          script={str(section.headingScript)}
          initial={str(section.headingInitial)}
          caps={str(section.headingCaps)}
        />
        {str(section.subtext).trim() ? <p className="lc-spaced lc-q-sub">{str(section.subtext)}</p> : null}
      </div>
      <div className="lc-q-img">
        {str(section.rightImage) ? <img src={str(section.rightImage)} alt={str(section.rightAlt)} loading="lazy" /> : null}
      </div>
    </section>
  );
}

export function LacelleFaqSection({ section }: { section: KitSection }) {
  const items = list(section.items).filter((it) => str(it.question).trim());
  const [openMap, setOpenMap] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(items.map((it, i) => [i, Boolean(it.openByDefault)]))
  );
  if (items.length === 0) return null;
  const heading = str(section.heading).trim();

  return (
    <section className="lc-faq">
      {heading ? <h2 className="lc-faq-title">{heading}</h2> : null}
      <div className="lc-acc">
        {items.map((item, idx) => {
          const open = Boolean(openMap[idx]);
          return (
            <div key={`${str(item.question)}-${idx}`} className="lc-acc-item" data-open={open ? "true" : "false"}>
              <button
                type="button"
                className="lc-acc-btn"
                aria-expanded={open}
                onClick={() => setOpenMap((prev) => ({ ...prev, [idx]: !open }))}
              >
                <span>{str(item.question)}</span>
                <ChevronIcon size={19} />
              </button>
              {open ? <div className="lc-acc-body">{str(item.answer)}</div> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function StudioSocialSection({ section }: { section: KitSection }) {
  const handle = str(section.handle).trim();
  const handleHref = safeSocialHref(section.handleUrl);
  const imgs = [
    { src: str(section.image1), alt: str(section.image1Alt) },
    { src: str(section.image2), alt: str(section.image2Alt) },
  ].filter((i) => i.src);

  return (
    <section className="lc-studio">
      <div className="lc-studio-copy">
        <Lockup
          variant="studio"
          line1={str(section.headingLine1)}
          script={str(section.headingScript)}
          initial={str(section.headingInitial)}
          caps={str(section.headingCaps)}
        />
        {handle ? (
          handleHref ? (
            <a href={handleHref} target="_blank" rel="noopener noreferrer" className="lc-studio-handle">
              <InstagramIcon size={20} className="lc-studio-ig" />
              <span>{handle}</span>
            </a>
          ) : (
            <span className="lc-studio-handle">
              <InstagramIcon size={20} className="lc-studio-ig" />
              <span>{handle}</span>
            </span>
          )
        ) : null}
      </div>
      {imgs.length > 0 ? (
        <div className="lc-phone-wrap">
          <div className="lc-phone">
            <div className="lc-phone-notch" aria-hidden="true" />
            <div className="lc-phone-screen">
              {imgs.map((img, i) => (
                <img key={`${img.src}-${i}`} src={img.src} alt={img.alt} loading="lazy" />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function ProductShelfSection({ section }: { section: KitSection }) {
  const { products = [], isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const limit = Math.max(1, Number(section.limit ?? 4) || 4);
  const pickedIds = Array.isArray(section.productIds) ? (section.productIds as string[]) : [];
  const categoryId = str(section.categoryId).trim();
  const hideSoldOut = section.hideSoldOut === true;

  const shown = selectLacelleShelfProducts({
    products,
    pickedIds,
    categoryId,
    hideSoldOut,
    isPreview: Boolean(isPreview),
    limit,
  });
  if (shown.length === 0) return null;

  const heading = str(section.heading).trim();
  const viewAllLabel = str(section.viewAllLabel).trim();
  const viewAllHref = kitHref(section.viewAllLink, getStoreLink);
  const shelfSoldOutLabel = "soldOutLabel" in section ? str(section.soldOutLabel) : undefined;

  return (
    <section className="lc-shelf">
      {heading || viewAllLabel ? (
        <div className="lc-shelf-head">
          {heading ? <h2 className="lc-shelf-title">{heading}</h2> : <span />}
          {viewAllLabel && viewAllHref ? (
            <Link href={viewAllHref} className="lc-view-all">
              {viewAllLabel}
            </Link>
          ) : null}
        </div>
      ) : null}
      <div
        className="lc-grid"
        data-columns={str(section.columns, "4")}
        data-columns-mobile={str(section.columnsMobile, "2")}
      >
        {shown.map((product: any) => (
          <ProductCard inShelf key={product.id} product={product} soldOutLabel={shelfSoldOutLabel} />
        ))}
      </div>
    </section>
  );
}

function NewsletterSection({ section }: { section: KitSection }) {
  const { store, subdomain, isPreview } = useStorefront();
  const form = resolveNewsletterFormConfig(
    {
      ...section,
      newsletterAction: section.newsletterAction,
      newsletterFieldName: section.newsletterFieldName,
    },
    Boolean(isPreview)
  );
  const consentText = str(section.consentText).trim() || DEFAULT_NEWSLETTER_CONSENT;
  const signup = useNewsletterSignup({
    storeId: store?.id ?? null,
    subdomain: subdomain ?? null,
    isPreview: Boolean(isPreview),
    action: form.action,
    fieldName: form.fieldName,
    consentText,
  });
  if (!form.visible) return null;
  const subtextLines = str(section.subtext)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const hint = str(section.placeholder);
  const label = str(section.buttonLabel).trim() || "Sign up";

  return (
    <section className="lc-letter">
      <Lockup
        variant="letter"
        line1={str(section.headingLine1)}
        script={str(section.headingScript)}
        initial={str(section.headingInitial)}
        caps={str(section.headingCaps)}
      />
      {subtextLines.length > 0 ? (
        <p className="lc-spaced lc-letter-sub">
          {subtextLines.map((line, i) => (
            <span key={i} className="lc-letter-sub-line">
              {line}
            </span>
          ))}
        </p>
      ) : null}
      <form
        className="lc-nl-form"
        noValidate
        onSubmit={signup.handleSubmit}
      >
        <input {...signup.honeypotProps} />
        <input
          type="email"
          name={form.fieldName}
          required
          value={signup.email}
          onChange={(e) => signup.setEmail(e.target.value)}
          className="lc-field lc-nl-input"
          placeholder={hint}
          aria-label={hint || label}
          autoComplete="email"
        />
        <button type="submit" disabled={signup.submitting} className="lc-nl-go" aria-label={label}>
          <ArrowIcon size={20} />
        </button>
        <p className="lc-nl-status" style={{ opacity: 0.75 }}>
          {consentText}
        </p>
        <p className="lc-nl-status" role="status">
          {signup.message}
        </p>
      </form>
    </section>
  );
}

function LatestPostsSection({ section }: { section: KitSection }) {
  const { store, posts = [], isPreview, themeDef } = useStorefront();
  const getStoreLink = useStoreLink();
  const view = latestPostsView({
    posts,
    setting: section.limit,
    order: section.order,
    chosen: section.chosen,
    planName: store?.current_plan_name,
    isPreview: Boolean(isPreview),
    themeCode: themeDef?.code,
    sampleKind: "store",
  });
  // The demo has no blog row; the editor of a store whose plan has a blog shows it.
  if (!view.show || (isPreview && !store?.current_plan_name)) return null;
  const shown = section.order === "oldest" && !view.note ? [...view.posts].reverse() : view.posts;
  const heading = str(section.heading).trim();
  const viewAllLabel = str(section.viewAllLabel).trim();

  return (
    <section className="lc-shelf">
      {heading || viewAllLabel ? (
        <div className="lc-shelf-head">
          {heading ? <h2 className="lc-shelf-title">{heading}</h2> : <span />}
          {viewAllLabel ? (
            <Link href={getStoreLink("/blog")} className="lc-view-all">
              {viewAllLabel}
            </Link>
          ) : null}
        </div>
      ) : null}
      {view.note && !store?.isShowcase ? <p className="lc-muted">{view.note}</p> : null}
      <div className="lc-journal-grid">
        {shown.map((post) => {
          const cover = post.coverUrl || "";
          const summary = post.summary || "";
          return (
            <Link key={post.id ?? post.slug} href={getStoreLink(`/blog/${post.slug}`)} className="lc-post-card">
              {cover ? (
                <div className="lc-post-card-media">
                  <img src={cover} alt={post.coverAlt || post.title} loading="lazy" />
                </div>
              ) : null}
              <h3>{post.title}</h3>
              {summary ? <p>{summary}</p> : null}
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function renderLacelleSection(section: KitSection): React.ReactNode {
  switch (section.type) {
    case "lacelle_hero":
    case "hero":
      return <HeroSection section={section} />;
    case "marquee_strip":
      return <MarqueeStripSection section={section} />;
    case "category_tiles":
      return <CategoryTilesSection section={section} />;
    case "quality_banner":
      return <QualityBannerSection section={section} />;
    case "lacelle_faq":
    case "faq":
      return <LacelleFaqSection section={section} />;
    case "studio_social":
      return <StudioSocialSection section={section} />;
    case "product_shelf":
      return <ProductShelfSection section={section} />;
    case "latest_posts":
      return <LatestPostsSection section={section} />;
    case "lacelle_newsletter":
    case "newsletter":
      return <NewsletterSection section={section} />;
    case "shop_page":
    case "product_card":
    case "search_overlay":
      return null;
    default:
      return null;
  }
}
