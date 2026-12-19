"use client";

import React from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, list, str, type KitSection } from "@/components/themes/shop-kit/shared";

/** Picture tiles to the collections, each name written over the foot of its photo. */
export default function CategoryTiles({ s }: { s: KitSection }) {
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const tiles = list(s.tiles).filter((t) => str(t.image) || str(t.title));
  if (tiles.length === 0) return null;

  return (
    <section className="rv-section kit-wrap">
      {str(s.eyebrow) ? (
        <p className="rv-cats-eyebrow" {...editable(isPreview, "eyebrow")}>
          {str(s.eyebrow)}
        </p>
      ) : null}
      {str(s.heading) ? (
        <h2 className="rv-cats-title pc-heading" {...editable(isPreview, "heading")}>
          {str(s.heading)}
        </h2>
      ) : null}
      <ul className="rv-cats" data-columns={str(s.columns, "2")} data-grayscale={s.grayscale !== false || undefined}>
        {tiles.map((tile, i) => {
          const href = kitHref(tile.link, getStoreLink);
          const body = (
            <>
              {str(tile.image) ? (
                <img src={str(tile.image)} alt={str(tile.imageAlt)} loading="lazy" style={{ objectPosition: str(tile.focus, "center") }} />
              ) : null}
              <span className="rv-cat-words">
                {str(tile.title) ? <span className="rv-cat-name">{str(tile.title)}</span> : null}
                {str(tile.text) ? <span className="rv-cat-text">{str(tile.text)}</span> : null}
                {href && str(tile.buttonLabel) ? <span className="rv-cat-text">{str(tile.buttonLabel)}</span> : null}
              </span>
            </>
          );
          return (
            <li key={i}>
              {href ? (
                <Link href={href} className="rv-cat">
                  {body}
                </Link>
              ) : (
                <div className="rv-cat">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
