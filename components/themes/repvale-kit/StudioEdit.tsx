"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { sliderProducts } from "@/components/themes/shop-kit/sections";
import { editable, kitHref, str, type KitSection } from "@/components/themes/shop-kit/shared";
import ProductCard from "./ProductCard";

/** A sideways row of products with arrows, and a progress line on phones. */
export default function StudioEdit({ s }: { s: KitSection }) {
  const { products, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const track = useRef<HTMLUListElement>(null);
  const [bar, setBar] = useState({ start: 0, size: 1 });
  const shown = sliderProducts(s, products);

  const measure = useCallback(() => {
    const el = track.current;
    if (!el || el.scrollWidth === 0) return;
    setBar({ start: el.scrollLeft / el.scrollWidth, size: Math.min(el.clientWidth / el.scrollWidth, 1) });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, shown.length]);

  if (shown.length === 0) return null;
  const href = kitHref(s.link, getStoreLink);
  const move = (direction: 1 | -1) =>
    track.current?.scrollBy({ left: direction * track.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section className="rv-section kit-wrap">
      <div className="rv-head">
        {str(s.heading) ? (
          <h2 className="rv-title pc-heading" {...editable(isPreview, "heading")}>
            {str(s.heading)}
          </h2>
        ) : null}
        <div className="rv-head-tools">
          {href && str(s.linkLabel) ? (
            <Link href={href} className="rv-view-all">
              <span {...editable(isPreview, "linkLabel")}>{str(s.linkLabel)}</span>
            </Link>
          ) : null}
          {bar.size < 1 ? (
            <>
              <button type="button" className="rv-arrow" onClick={() => move(-1)} aria-label={t.previous}>
                <ChevronLeft aria-hidden="true" />
              </button>
              <button type="button" className="rv-arrow" onClick={() => move(1)} aria-label={t.next}>
                <ChevronRight aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>
      </div>
      {str(s.intro) ? (
        <p className="rv-intro" {...editable(isPreview, "intro")}>
          {str(s.intro)}
        </p>
      ) : null}
      <ul className="rv-row" ref={track} onScroll={measure}>
        {shown.map((product: any) => (
          <li key={product.id}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
      {bar.size < 1 ? (
        <div className="rv-progress" aria-hidden="true">
          <span style={{ width: `${bar.size * 100}%`, marginLeft: `${bar.start * 100}%` }} />
        </div>
      ) : null}
    </section>
  );
}
