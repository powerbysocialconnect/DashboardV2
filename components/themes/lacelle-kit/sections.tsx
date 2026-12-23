"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { kitHref, list, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { resolveCategoryTiles, resolvePickedProducts } from "@/lib/themes/catalogPicker";
import { Lockup } from "./Lockup";
import ProductCard from "./ProductCard";

function HeroSection({ section }: { section: KitSection }) {
  const getStoreLink = useStoreLink();
  const ctaLabel = str(section.ctaLabel).trim();
  const ctaHref = kitHref(section.ctaLink, getStoreLink);
  const img = str(section.image).trim();
  return (
    <section className="lc-hero">
      <div className="lc-hero-media">
        {img ? <img src={img} alt={str(section.imageAlt)} /> : null}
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
  const speed = Math.max(15, Math.min(120, Number(section.speed ?? 48) || 48));
  const repeats = Array.from({ length: 12 }, (_, i) => i);
  const track = (
    <div className="lc-strip-track" style={{ ["--lc-marquee-speed" as string]: `${speed}s` }}>
      {repeats.map((i) => (
        <span key={i} aria-hidden={i > 0 ? true : undefined}>
          {msg}
        </span>
      ))}
    </div>
  );
  return (
    <div className="lc-strip" data-pause={section.pauseOnHover !== false ? "true" : "false"}>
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

function CategoryTilesSection({ section }: { section: KitSection }) {
  const { categories = [], products = [], isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const tiles = resolveCategoryTiles(section.tiles, categories, {
    isPreview: Boolean(isPreview),
    products,
  });
  if (tiles.length === 0) return null;

  return (
    <section className="lc-tiles" aria-label="Shop by category">
      {tiles.map((tile, idx) => {
        const href = tile.link ? getStoreLink(tile.link) : getStoreLink("/collections/all");
        const initial = str(tile.subtitle || tile.title.charAt(0)).toUpperCase();
        return (
          <Link key={`${tile.title}-${idx}`} href={href} className="lc-tile">
            <span className="lc-tile-media">
              {tile.image ? <img src={tile.image} alt={tile.title} loading="lazy" decoding="async" /> : null}
              <span className="lc-tile-initial" aria-hidden="true">
                {initial}
              </span>
              <span className="lc-tile-word" aria-hidden="true">
                {tile.title}
              </span>
            </span>
            <span className="lc-tile-link">
              <span>{tile.title}</span>
              <ArrowRight size={19} strokeWidth={1.55} aria-hidden="true" />
            </span>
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

function FaqSection({ section }: { section: KitSection }) {
  const items = list(section.items).filter((it) => str(it.question).trim());
  const [openMap, setOpenMap] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(items.map((it, i) => [i, Boolean(it.openByDefault)]))
  );
  if (items.length === 0) return null;

  return (
    <section className="lc-faq">
      <h2 className="lc-faq-title">{str(section.heading) || "Questions"}</h2>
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
                <ChevronDown size={19} strokeWidth={1.55} aria-hidden="true" />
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
  const handleHref = str(section.handleUrl).trim();
  const imgs = [
    { src: str(section.image1), alt: str(section.image1Alt) },
    { src: str(section.image2), alt: str(section.image2Alt) },
    { src: str(section.image3), alt: str(section.image3Alt) },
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
              {handle}
            </a>
          ) : (
            <span className="lc-studio-handle">{handle}</span>
          )
        ) : null}
      </div>
      {imgs.length > 0 ? (
        <div className="lc-phone-wrap">
          <div className="lc-phone">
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

  let shown: any[];
  if (pickedIds.length > 0) {
    shown = resolvePickedProducts(pickedIds, products, { isPreview: Boolean(isPreview), hideSoldOut }).items;
  } else if (categoryId) {
    shown = products.filter((p: any) => p.category_id === categoryId && (!hideSoldOut || Number(p.stock ?? 1) > 0));
  } else {
    shown = products.filter((p: any) => !hideSoldOut || Number(p.stock ?? 1) > 0);
  }
  shown = shown.slice(0, limit);
  if (shown.length === 0) return null;

  const heading = str(section.heading).trim();
  const viewAllLabel = str(section.viewAllLabel).trim();
  const viewAllHref = kitHref(section.viewAllLink, getStoreLink);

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
      <div className="lc-grid" data-columns={str(section.columns, "4")}>
        {shown.map((product: any) => (
          <ProductCard key={product.id} product={product} soldOutLabel={str(section.soldOutLabel) || "Sold out"} />
        ))}
      </div>
    </section>
  );
}

function NewsletterSection({ section }: { section: KitSection }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setStatus(str(section.errorText) || "Please enter a valid email address.");
      return;
    }
    setStatus(str(section.successText) || "Thank you for signing up.");
    setEmail("");
  }

  return (
    <section className="lc-letter">
      <Lockup
        variant="letter"
        line1={str(section.headingLine1)}
        script={str(section.headingScript)}
        initial={str(section.headingInitial)}
        caps={str(section.headingCaps)}
      />
      {str(section.subtext).trim() ? <p className="lc-spaced lc-letter-sub">{str(section.subtext)}</p> : null}
      <form className="lc-nl-form" onSubmit={onSubmit} noValidate>
        <input
          type="email"
          className="lc-field lc-nl-input"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status) setStatus("");
          }}
          placeholder={str(section.placeholder) || "Email address"}
          aria-label={str(section.placeholder) || "Email address"}
          autoComplete="email"
        />
        <button type="submit" className="lc-nl-go" aria-label={str(section.buttonLabel) || "Sign up"}>
          <ArrowRight size={20} strokeWidth={1.55} aria-hidden="true" />
        </button>
        <p className="lc-nl-status" role="status">
          {status}
        </p>
      </form>
    </section>
  );
}

function LatestPostsSection({ section }: { section: KitSection }) {
  const { blogPosts = [], planHasBlog } = useStorefront() as any;
  const getStoreLink = useStoreLink();
  if (!planHasBlog) return null;
  const posts = Array.isArray(blogPosts) ? [...blogPosts] : [];
  if (posts.length === 0) return null;
  if (section.order === "oldest") posts.reverse();
  const limit = Math.max(1, Number(section.limit ?? 3) || 3);
  const shown = posts.slice(0, limit);
  const viewAllLabel = str(section.viewAllLabel).trim();

  return (
    <section className="lc-shelf">
      <div className="lc-shelf-head">
        <h2 className="lc-shelf-title">{str(section.heading) || "The Hair Journal"}</h2>
        {viewAllLabel ? (
          <Link href={getStoreLink("/blog")} className="lc-view-all">
            {viewAllLabel}
          </Link>
        ) : null}
      </div>
      <div className="lc-journal-grid">
        {shown.map((post: any) => (
          <Link key={post.id ?? post.slug} href={getStoreLink(`/blog/${post.slug}`)} className="lc-post-card">
            {post.cover_image ? (
              <div className="lc-post-card-media">
                <img src={post.cover_image} alt={post.title} loading="lazy" />
              </div>
            ) : null}
            <h3>{post.title}</h3>
            {post.excerpt ? <p>{post.excerpt}</p> : null}
          </Link>
        ))}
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
      return <FaqSection section={section} />;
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
    case "search_overlay":
      return null;
    default:
      return null;
  }
}
