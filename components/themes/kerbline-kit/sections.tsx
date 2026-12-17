"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { sliderProducts } from "@/components/themes/shop-kit/sections";
import { editable, kitHref, list, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { planHasBlog } from "@/lib/blog/plan";
import ProductCard from "./ProductCard";

function Hero({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const image = str(s.image);
  const phone = str(s.mobileImage);
  const href = kitHref(s.link, getStoreLink);
  const focus = str(s.focus, "center");
  const mobileFocus = str(s.mobileFocus, "center");

  return (
    <section className="kl-hero">
      <div className="kl-hero-copy">
        {str(s.eyebrow) ? (
          <p className="kl-eyebrow kl-eyebrow--lime" {...editable(isPreview, "eyebrow")}>
            {str(s.eyebrow)}
          </p>
        ) : null}
        {str(s.heading) ? (
          <h1 className="kl-display kl-hero-title" {...editable(isPreview, "heading")}>
            {str(s.heading)}
          </h1>
        ) : null}
        {str(s.text) ? (
          <p className="kl-hero-sub" {...editable(isPreview, "text")}>
            {str(s.text)}
          </p>
        ) : null}
        {href && str(s.buttonLabel) ? (
          <Link href={href} className="kl-btn kl-btn--lime">
            <span {...editable(isPreview, "buttonLabel")}>{str(s.buttonLabel)}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      <div className="kl-hero-media">
        {image || phone ? (
          <picture>
            {phone ? <source media="(max-width: 959px)" srcSet={phone} /> : null}
            <img
              src={image || phone}
              alt={str(s.imageAlt)}
              style={{ objectPosition: phone ? mobileFocus : focus }}
              fetchPriority="high"
            />
          </picture>
        ) : null}
      </div>
    </section>
  );
}

function FeaturedDrop({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const href = kitHref(s.link, getStoreLink);
  const image = str(s.image);

  return (
    <section className="kl-featured">
      <div className="kl-wrap">
        <div className="kl-featured-grid">
          <div className="kl-featured-media">
            {image ? (
              <img src={image} alt={str(s.imageAlt)} style={{ objectPosition: str(s.focus, "center") }} loading="lazy" />
            ) : null}
          </div>
          <div className="kl-featured-copy">
            {str(s.eyebrow) ? (
              <p className="kl-eyebrow" {...editable(isPreview, "eyebrow")}>
                {str(s.eyebrow)}
              </p>
            ) : null}
            {str(s.heading) ? (
              <h2 className="kl-display kl-featured-title" {...editable(isPreview, "heading")}>
                {str(s.heading)}
              </h2>
            ) : null}
            {str(s.text) ? (
              <p className="kl-featured-desc" {...editable(isPreview, "text")}>
                {str(s.text)}
              </p>
            ) : null}
            {href && str(s.buttonLabel) ? (
              <Link href={href} className="kl-btn kl-btn--dark">
                <span {...editable(isPreview, "buttonLabel")}>{str(s.buttonLabel)}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function Categories({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const items = list(s.items).filter((row) => str(row.label).trim() && kitHref(row.link, getStoreLink));
  if (items.length === 0) return null;

  return (
    <section className="kl-cats">
      <div className="kl-wrap">
        {str(s.heading) ? (
          <h2 className="kl-display kl-sec-title-sm" {...editable(isPreview, "heading")}>
            {str(s.heading)}
          </h2>
        ) : null}
        <div className="kl-cats-grid">
          {items.map((item, i) => (
            <Link key={`${str(item.label)}-${i}`} href={kitHref(item.link, getStoreLink)} className="kl-cat-link">
              <span>{str(item.label)}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function NewArrivals({ s }: { s: KitSection }) {
  const { products, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const shown = sliderProducts(s, products);
  if (shown.length === 0) return null;
  const href = kitHref(s.link || "/collections/all", getStoreLink);

  return (
    <section className="kl-arrivals">
      <div className="kl-wrap">
        <div className="kl-section-head">
          {str(s.heading) ? (
            <h2 className="kl-display kl-sec-title-lg" {...editable(isPreview, "heading")}>
              {str(s.heading)}
            </h2>
          ) : (
            <span />
          )}
          {href && str(s.linkLabel) ? (
            <Link href={href} className="kl-shop-all">
              <span {...editable(isPreview, "linkLabel")}>{str(s.linkLabel)}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          ) : null}
        </div>
        <div className="kl-grid-4">
          {shown.map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}

function LatestPosts({ s }: { s: KitSection }) {
  const { store, posts = [], isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const hasBlog = store?.current_plan_name ? planHasBlog(store.current_plan_name) : Boolean(isPreview);
  if (!hasBlog || posts.length === 0) return null;

  const limit = Math.max(1, Number(s.limit) || 3);
  const chosenIds = Array.isArray(s.chosen) ? s.chosen.map(String) : [];
  const listPosts =
    s.order === "chosen" && chosenIds.length > 0
      ? chosenIds.map((id) => posts.find((p: any) => String(p.id) === id)).filter(Boolean).slice(0, limit)
      : posts.slice(0, limit);

  if (listPosts.length === 0) return null;

  return (
    <section className="kl-arrivals">
      <div className="kl-wrap">
        <div className="kl-section-head">
          {str(s.title) ? (
            <h2 className="kl-display kl-sec-title-lg" {...editable(isPreview, "title")}>
              {str(s.title)}
            </h2>
          ) : (
            <span />
          )}
          {str(s.linkLabel) ? (
            <Link href={getStoreLink("/blog")} className="kl-shop-all">
              <span {...editable(isPreview, "linkLabel")}>{str(s.linkLabel)}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          ) : null}
        </div>
        <div className="kl-grid-4">
          {listPosts.map((post: any) => (
            <article key={post.id} className="kl-card">
              <Link href={getStoreLink(`/blog/${post.slug}`)}>
                <div className="kl-card-media">
                  {post.coverUrl ? <img src={post.coverUrl} alt={post.coverAlt || post.title} loading="lazy" /> : null}
                </div>
                <h3 className="kl-card-title" style={{ marginTop: 10 }}>{post.title}</h3>
                {post.summary ? <p className="kl-card-meta">{post.summary}</p> : null}
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function renderKerblineSection(s: KitSection): React.ReactNode {
  switch (s.type) {
    case "kerbline_hero":
      return <Hero s={s} />;
    case "kerbline_featured":
      return <FeaturedDrop s={s} />;
    case "kerbline_categories":
      return <Categories s={s} />;
    case "product_slider":
      return <NewArrivals s={s} />;
    case "latest_posts":
      return <LatestPosts s={s} />;
    case "newsletter":
    case "product_cards":
    case "collection_page":
    case "journal_page":
    case "search_overlay":
      return null;
    default:
      return null;
  }
}
