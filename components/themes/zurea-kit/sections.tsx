"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, type KitSection } from "@/components/themes/shop-kit/shared";
import ZureaProductCard from "./ProductCard";
import { matchesCategory } from "./shared";
import { resolveCategoryTile } from "@/lib/themes/catalogPicker";
import Icon from "./icons";

function HeroSection({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const slides = useMemo(() => {
    const raw = list(s.slides);
    return raw.filter((sl) => sl && (str(sl.title) || str(sl.desktopImage) || str(sl.buttonLabel)));
  }, [s.slides]);

  const [index, setIndex] = useState(0);
  if (slides.length === 0) return null;

  const safeIndex = ((index % slides.length) + slides.length) % slides.length;
  const current = slides[safeIndex];
  const isPromo = str(current.layout) === "promo";
  const desktopImg = str(current.desktopImage);
  const mobileImg = str(current.mobileImage) || desktopImg;
  const href = kitHref(current.buttonLink || "/collections/all", getStoreLink);

  return (
    <section className="zu-hero-section" aria-label="Featured campaign">
      <div className="zu-container">
        <div className="zu-hero-card">
          {slides.length > 1 ? (
            <button
              type="button"
              className="zu-hero-arrow zu-hero-arrow--prev"
              aria-label={str(s.prevLabel, "Previous slide")}
              onClick={() => setIndex((i) => (i - 1 + slides.length) % slides.length)}
            >
              <span className="zu-hero-arrow-box">
                <Icon name="left" size={16} />
              </span>
            </button>
          ) : null}

          <div className={`zu-hero-slide${isPromo ? " zu-hero-slide--promo" : ""}`}>
            <div className="zu-hero-media">
              {desktopImg ? (
                <picture>
                  {mobileImg !== desktopImg ? <source media="(max-width: 767px)" srcSet={mobileImg} /> : null}
                  <img src={desktopImg} alt={str(current.alt || current.title)} />
                </picture>
              ) : null}
            </div>
            <div className="zu-hero-copy">
              {str(current.title) ? (
                <h1 className="zu-hero-title" {...editable(isPreview, `slides.${safeIndex}.title`)}>
                  {str(current.title)}
                </h1>
              ) : null}
              {str(current.subtitle) ? (
                <p className="zu-hero-sub" {...editable(isPreview, `slides.${safeIndex}.subtitle`)}>
                  {str(current.subtitle)}
                </p>
              ) : null}
              {str(current.buttonLabel) && href ? (
                <Link className="zu-btn-primary zu-hero-cta" href={href} {...editable(isPreview, `slides.${safeIndex}.buttonLabel`)}>
                  {str(current.buttonLabel)}
                </Link>
              ) : null}
            </div>
          </div>

          {slides.length > 1 ? (
            <button
              type="button"
              className="zu-hero-arrow zu-hero-arrow--next"
              aria-label={str(s.nextLabel, "Next slide")}
              onClick={() => setIndex((i) => (i + 1) % slides.length)}
            >
              <span className="zu-hero-arrow-box">
                <Icon name="right" size={16} />
              </span>
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function PromosSection({ s }: { s: KitSection }) {
  const { categories = [], products = [], isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  // The editor clears the sample title and photo when a category is picked, so the category's own name and photo fill in.
  const cards = list(s.cards)
    .map((card, index) => {
      const key = str(card?.category);
      const matched = key ? categories.find((c: any) => String(c.id) === key || String(c.slug) === key) : null;
      const tile = key
        ? resolveCategoryTile(
            { categoryId: matched ? String(matched.id) : key, title: str(card.title), image: str(card.image) },
            categories as any,
            { isPreview: Boolean(isPreview), requireProducts: false, products: products as any }
          )
        : { title: str(card?.title), image: str(card?.image), link: card?.buttonLink || "/collections/all" };
      return { card, index, tile };
    })
    .filter(({ tile }) => tile && (tile.title || tile.image));
  if (cards.length === 0) return null;

  return (
    <section className="zu-promos-section" aria-label="Category highlights">
      <div className="zu-container">
        <div className="zu-promos-grid">
          {cards.map(({ card, index: i, tile }) => {
            const title = tile!.title;
            const image = tile!.image;
            const href = kitHref(tile!.link, getStoreLink);
            const bgStyle = str(card.bgColor) ? ({ background: str(card.bgColor) } as React.CSSProperties) : undefined;
            return (
              <article key={`${title}-${i}`} className="zu-promo-card" style={bgStyle}>
                <div className="zu-promo-img-wrap">
                  {image ? <img className={!bgStyle ? "zu-promo-img--blend" : undefined} src={image} alt={str(card.image) ? str(card.alt || title) : title} width={220} height={220} loading="lazy" /> : null}
                </div>
                <div className="zu-promo-copy">
                  {isPreview && "editorNotice" in tile! && tile.editorNotice ? <span className="zu-editor-note">{tile.editorNotice}</span> : null}
                  {title ? (
                    <h2 className="zu-promo-title" {...editable(isPreview, `cards.${i}.title`)}>
                      {title}
                    </h2>
                  ) : null}
                  {str(card.buttonLabel) && href ? (
                    <Link className="zu-btn-primary zu-promo-btn" href={href} {...editable(isPreview, `cards.${i}.buttonLabel`)}>
                      {str(card.buttonLabel)}
                    </Link>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function FeaturedProductsSection({ s }: { s: KitSection }) {
  const { products = [], categories = [], isPreview } = useStorefront();
  const perPage = Math.max(2, Math.min(24, Number(s.perPage) || 8));

  const tabs = useMemo(
    () =>
      [
        {
          id: "tab1",
          label: str(s.tab1Label, "Featured Products"),
          category: str(s.tab1Category),
          picked: Array.isArray(s.tab1Products) ? s.tab1Products.map(String) : [],
          reverse: false,
        },
        {
          id: "tab2",
          label: str(s.tab2Label, "New Products"),
          category: str(s.tab2Category),
          picked: Array.isArray(s.tab2Products) ? s.tab2Products.map(String) : [],
          reverse: true,
        },
        {
          id: "tab3",
          label: str(s.tab3Label, "Curated Edit"),
          category: str(s.tab3Category),
          picked: Array.isArray(s.tab3Products) ? s.tab3Products.map(String) : [],
          reverse: false,
        },
      ].filter((t) => t.label.trim().length > 0),
    [s.tab1Label, s.tab1Category, s.tab1Products, s.tab2Label, s.tab2Category, s.tab2Products, s.tab3Label, s.tab3Category, s.tab3Products]
  );

  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id ?? "tab1");
  const [page, setPage] = useState(0);

  const activeProducts = useMemo(() => {
    const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
    const base = products.filter((p: any) => p && p.active !== false);
    if (!activeTab) return base;
    if (activeTab.picked.length > 0) {
      return activeTab.picked.map((id) => base.find((p: any) => String(p.id) === id || String(p.slug) === id)).filter(Boolean);
    }
    if (activeTab.category) {
      return base.filter((p: any) => matchesCategory(p, activeTab.category, categories));
    }
    if (activeTab.id === "tab2") {
      return [...base].reverse();
    }
    if (activeTab.id === "tab3" && base.length > 4) {
      const half = Math.ceil(base.length / 2);
      return [...base.slice(half), ...base.slice(0, half)];
    }
    return base;
  }, [activeTabId, tabs, products, categories]);

  const totalPages = Math.max(1, Math.ceil(activeProducts.length / perPage));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = activeProducts.slice(safePage * perPage, safePage * perPage + perPage);

  return (
    <section className="zu-products-section" id="featured-products">
      <div className="zu-container">
        {str(s.heading) ? (
          <h2 className="zu-section-heading" {...editable(isPreview, "heading")}>
            {str(s.heading)}
          </h2>
        ) : null}
        {s.showIcon !== false ? (
          <div className="zu-heading-icon" aria-hidden="true">
            <Icon name="bag" size={18} />
          </div>
        ) : null}

        <div className="zu-products-toolbar">
          <span className="zu-tabs-spacer" aria-hidden="true" />
          <div className="zu-tabs-row" role="group" aria-label="Product collections">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className="zu-tab-btn"
                aria-pressed={tab.id === (tabs.find((t) => t.id === activeTabId)?.id ?? tabs[0]?.id)}
                onClick={() => {
                  setActiveTabId(tab.id);
                  setPage(0);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="zu-pager-arrows">
            <button
              type="button"
              className="zu-pager-btn"
              aria-label={str(s.prevLabel, "Previous products")}
              disabled={safePage <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <Icon name="left" size={14} />
            </button>
            <button
              type="button"
              className="zu-pager-btn"
              aria-label={str(s.nextLabel, "Next products")}
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              <Icon name="right" size={14} />
            </button>
          </div>
        </div>

        {slice.length === 0 ? (
          <div className="zu-empty-filter-msg">
            <p>{str(s.emptyText, "No products found in this category.")}</p>
            <button
              type="button"
              className="zu-btn-outline"
              onClick={() => {
                setActiveTabId(tabs[0]?.id ?? "tab1");
                setPage(0);
              }}
            >
              {str(s.showAllLabel, "Show all products")}
            </button>
          </div>
        ) : (
          <div className="zu-product-grid">
            {slice.map((product: any) => (
              <ZureaProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function renderZureaSection(section: KitSection): React.ReactNode {
  switch (section.type) {
    case "zurea_hero":
      return <HeroSection s={section} />;
    case "zurea_promos":
      return <PromosSection s={section} />;
    case "zurea_featured_products":
      return <FeaturedProductsSection s={section} />;
    case "related_products":
    case "complete_the_look":
    case "collection_page":
    case "wishlist_page":
    case "search_overlay":
    case "zurea_colours":
    default:
      return null;
  }
}
