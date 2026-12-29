"use client";

/** The four home page blocks. */
import React from "react";
import Link from "next/link";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { editable, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { pickProducts } from "@/components/themes/shelike-kit/pick";
import { EmbeddedFooterContext, useBrandText, usePageHref, useLiveLink } from "./shared";
import ProductCard from "./ProductCard";
import DeweFooter from "./Footer";

const lines = (text: string) =>
  text.split("\n").map((line, i) => (
    <React.Fragment key={i}>
      {i ? <br /> : null}
      {line}
    </React.Fragment>
  ));

function ButtonLink({ href, className = "btn", children }: { href: string; className?: string; children: React.ReactNode }) {
  if (!href) return null;
  return href.startsWith("/") ? (
    <Link className={className} href={href}>{children}</Link>
  ) : (
    <a className={className} href={href}>{children}</a>
  );
}

function Hero({ s }: { s: KitSection }) {
  const live = useLiveLink();
  const { isPreview } = useStorefront();
  const pageHref = usePageHref();
  return (
    <section className="hero">
      <picture>
        {str(s.mobileImage) ? <source media="(max-width:767px)" srcSet={str(s.mobileImage)} /> : null}
        {str(s.image) ? <img src={str(s.image)} alt={str(s.imageAlt)} fetchPriority="high" /> : null}
      </picture>
      <div className="wrap">
        <p className="eyebrow" {...editable(isPreview, "eyebrow")}>{str(s.eyebrow)}</p>
        <h1 {...editable(isPreview, "heading")}>{lines(str(s.heading))}</h1>
        <p className="sub" {...editable(isPreview, "sub")}>{str(s.sub)}</p>
        {str(s.buttonLabel) && live(s.buttonLink) ? (
          <ButtonLink className="btn hero-btn" href={pageHref(s.buttonLink)}>
            <span {...editable(isPreview, "buttonLabel")}>{str(s.buttonLabel)}</span>
            <img src="/themes/dewe-skin/header/arrow.svg" alt="" />
          </ButtonLink>
        ) : null}
      </div>
    </section>
  );
}

function Bestsellers({ s }: { s: KitSection }) {
  const { products, isPreview } = useStorefront();
  let picked = pickProducts(products, { source: s.source, categoryId: s.categoryId, productIds: s.productIds, offset: s.offset, limit: s.limit });
  // Picks that no longer exist fall back to the newest products, so the row is never empty by accident.
  if (picked.length === 0 && s.source === "manual") picked = pickProducts(products, { limit: s.limit });
  if (picked.length === 0) return null;
  return (
    <section className="best" id={str(s.anchorId) || undefined}>
      <div className="wrap">
        <h2 {...editable(isPreview, "title")}>{str(s.title)}</h2>
        <p className="sub" {...editable(isPreview, "sub")}>{str(s.sub)}</p>
        <div className="grid4">
          {picked.map((product: any) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}

function Philosophy({ s }: { s: KitSection }) {
  const live = useLiveLink();
  const { isPreview } = useStorefront();
  const pageHref = usePageHref();
  const brand = useBrandText();
  const cards = [
    { n: 1, anchor: s.card1Anchor, image: s.card1Image, alt: s.card1Alt, title: s.card1Title, text: s.card1Text, button: s.card1Button, link: s.card1Link },
    { n: 2, anchor: s.card2Anchor, image: s.card2Image, alt: s.card2Alt, title: s.card2Title, text: s.card2Text, button: s.card2Button, link: s.card2Link },
  ];
  return (
    <section className="phil">
      <div className="wrap">
        <h2 {...editable(isPreview, "title")}>{brand(s.title)}</h2>
        <div className="grid2">
          {cards.map((card) => (
            <article key={card.n} id={str(card.anchor) || undefined}>
              {str(card.image) ? <img src={str(card.image)} alt={brand(card.alt)} /> : null}
              <h3 {...editable(isPreview, `card${card.n}Title`)}>{brand(card.title)}</h3>
              <p {...editable(isPreview, `card${card.n}Text`)}>{brand(card.text)}</p>
              {str(card.button) && live(card.link) ? (
                <ButtonLink href={pageHref(card.link)}>
                  <span {...editable(isPreview, `card${card.n}Button`)}>{str(card.button)}</span>
                </ButtonLink>
              ) : null}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Morning and evening tips, shared by the home page and the product page. */
export function Tips({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const brand = useBrandText();
  return (
    <div className="tips">
      {[
        { time: "morning", title: s.morningTitle, text: s.morningText },
        { time: "evening", title: s.eveningTitle, text: s.eveningText },
      ].map(({ time, title, text }) => (
        <div key={time}>
          <h3 {...editable(isPreview, `${time}Title`)}>{str(title)}</h3>
          <p {...editable(isPreview, `${time}Text`)}>{brand(text)}</p>
        </div>
      ))}
    </div>
  );
}

function Routine({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const brand = useBrandText();
  return (
    <section className="closing" id={str(s.anchorId) || undefined}>
      <div className="wrap">
        {str(s.image) ? <img className="tray" src={str(s.image)} alt={brand(s.imageAlt)} /> : <span />}
        <div className="closing-copy">
          <h2 {...editable(isPreview, "title")}>{brand(s.title)}</h2>
          <Tips s={s} />
          <ClosingFooter />
        </div>
      </div>
    </section>
  );
}

/** Set by the layout: draws the footer here only when the routine block ends the home page. */
function ClosingFooter() {
  const inside = React.useContext(EmbeddedFooterContext);
  return inside ? <DeweFooter embedded /> : null;
}

export function renderDeweSection(section: KitSection): React.ReactNode | null {
  switch (section.type) {
    case "dewe_hero":
      return <Hero s={section} />;
    case "dewe_bestsellers":
      return <Bestsellers s={section} />;
    case "dewe_philosophy":
      return <Philosophy s={section} />;
    case "dewe_routine":
      return <Routine s={section} />;
    // Words and rows that other pages and the header read; none is a home page block of its own.
    case "search_overlay":
    case "product_cards":
    case "collection_page":
    case "wishlist_words":
    case "dewe_benefits":
    case "dewe_product_routine":
      return null;
    default:
      return null;
  }
}
