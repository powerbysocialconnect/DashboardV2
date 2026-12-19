"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, type KitSection } from "@/components/themes/shop-kit/shared";

/** Two editorial tiles side by side: a small full-length photo on grey next to a large portrait. */
export default function EditorialPair({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const panels = list(s.panels).filter((p) => str(p.image) || str(p.largeImage));
  if (panels.length === 0) return null;

  return (
    <section className="rv-section kit-wrap">
      <ul className="rv-pair" data-grayscale={s.grayscale !== false || undefined}>
        {panels.map((panel, i) => {
          const href = kitHref(panel.link, getStoreLink);
          const label = str(panel.linkLabel);
          return (
            <li key={i} className="rv-duo">
              <div className="rv-duo-side">
                {str(panel.image) ? (
                  <span className="rv-duo-figure">
                    <img src={str(panel.image)} alt={str(panel.imageAlt)} loading="lazy" />
                  </span>
                ) : null}
                {href && label ? (
                  <Link href={href} className="rv-duo-link">
                    <span {...editable(isPreview, "panels")}>{label}</span>
                  </Link>
                ) : null}
                {str(panel.caption) ? <p className="rv-duo-caption">{str(panel.caption)}</p> : null}
              </div>
              <div className="rv-duo-large">
                {str(panel.largeImage) ? <img src={str(panel.largeImage)} alt={str(panel.largeImageAlt)} loading="lazy" /> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
