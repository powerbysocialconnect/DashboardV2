"use client";

/** The four home page blocks. */
import React from "react";
import Link from "next/link";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { editable, str, type KitSection } from "@/components/themes/shop-kit/shared";
import { pickProducts } from "@/components/themes/shelike-kit/pick";
import { EmbeddedFooterContext, useBrandText, usePageHref } from "./shared";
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
        {str(s.buttonLabel) ? (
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
  let picked = pickProducts(products, s);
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
  const { isPreview } = useStorefront();
  const pageHref = usePageHref();
  const brand = useBrandText();
  return (
    <section className="phil">
      <div className="wrap">
        <h2 {...editable(isPreview, "title")}>{brand(s.title)}</h2>
        <div className="grid2">
          {[1, 2].map((n) => (
            <article key={n} id={str(s[`card${n}Anchor`]) || undefined}>
              {str(s[`card${n}Image`]) ? <img src={str(s[`card${n}Image`])} alt={brand(s[`card${n}Alt`])} /> : null}
              <h3 {...editable(isPreview, `card${n}Title`)}>{brand(s[`card${n}Title`])}</h3>
              <p {...editable(isPreview, `card${n}Text`)}>{brand(s[`card${n}Text`])}</p>
              {str(s[`card${n}Button`]) ? (
                <ButtonLink href={pageHref(s[`card${n}Link`])}>
                  <span {...editable(isPreview, `card${n}Button`)}>{str(s[`card${n}Button`])}</span>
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
      {["morning", "evening"].map((time) => (
        <div key={time}>
          <h3 {...editable(isPreview, `${time}Title`)}>{str(s[`${time}Title`])}</h3>
          <p {...editable(isPreview, `${time}Text`)}>{brand(s[`${time}Text`])}</p>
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
    default:
      return null;
  }
}
