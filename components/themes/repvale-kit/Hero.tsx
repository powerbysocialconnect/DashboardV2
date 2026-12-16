"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, type KitSection } from "@/components/themes/shop-kit/shared";

/** Campaign hero: photos side by side with one headline and one link for all of them. */
export default function RepvaleHero({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const panels = list(s.panels).filter((panel) => str(panel.image)).slice(0, 3);
  const heading = str(s.heading).trim();
  const href = kitHref(s.link, getStoreLink);
  const linkLabel = str(s.linkLabel).trim();
  if (panels.length === 0 && !heading) return null;
  return (
    <section
      className="rv-hero"
      data-count={panels.length}
      data-height={str(s.height, "tall")}
      data-grayscale={s.grayscale === false ? undefined : ""}
      data-words={str(s.headingColour, "dark")}
    >
      {panels.length > 0 ? (
        <div className="rv-hero-photos">
          {panels.map((panel, i) => (
            <picture key={i}>
              {str(panel.mobileImage) ? <source media="(max-width: 767px)" srcSet={str(panel.mobileImage)} /> : null}
              <img
                src={str(panel.image)}
                alt={str(panel.imageAlt)}
                style={
                  {
                    "--rv-focus": str(panel.focus, "center"),
                    "--rv-focus-phone": str(panel.mobileFocus, "center"),
                  } as React.CSSProperties
                }
              />
            </picture>
          ))}
        </div>
      ) : null}
      {heading || (href && linkLabel) ? (
        <div className="rv-hero-words">
          {heading ? (
            <h1 className="rv-hero-heading pc-heading" {...editable(isPreview, "heading")}>
              {heading}
            </h1>
          ) : null}
          {href && linkLabel ? (
            <Link href={href} className="rv-underline-link">
              <span {...editable(isPreview, "linkLabel")}>{linkLabel}</span>
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
