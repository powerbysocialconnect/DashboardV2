"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ActionButton, resolveActionHref, SectionMark, type LocalServiceSectionProps } from "./LocalServiceShared";

interface ServiceItem {
  title?: string;
  description?: string;
  priceNote?: string;
  image?: string;
  imageAlt?: string;
  linkLabel?: string;
  linkUrl?: string;
}

export function LocalServiceServicesGrid({
  data,
  isPreview,
  sectionId = "services",
  label,
  link,
  surface = true,
  className = "",
}: LocalServiceSectionProps) {
  if (data.enabled === false) return null;
  const items: ServiceItem[] = Array.isArray(data.items) ? data.items : [];
  const ctaHref = resolveActionHref(data.ctaUrl, link);

  return (
    <SectionMark sectionId={sectionId} label={label} isPreview={isPreview}>
      <section className={`pc-ls-section ${surface ? "pc-ls-section--surface" : ""} ${className}`.trim()}>
        <div className="pc-ls-inner">
          <div className="pc-ls-head">
            {data.eyebrow ? <p className="pc-ls-eyebrow">{data.eyebrow}</p> : null}
            {data.heading ? <h2 className="pc-ls-heading">{data.heading}</h2> : null}
            {data.intro ? <p className="pc-ls-intro">{data.intro}</p> : null}
          </div>

          <div className="pc-ls-grid">
            {items.map((item, i) => {
              const itemHref = resolveActionHref(item.linkUrl, link);
              return (
                <article key={i} className="pc-ls-card">
                  {item.image ? (
                    <div className="pc-ls-card-img">
                      <img src={item.image} alt={String(item.imageAlt || item.title || "")} loading="lazy" />
                    </div>
                  ) : null}
                  {item.title ? <h3 className="pc-ls-card-title">{item.title}</h3> : null}
                  {item.description ? <p className="pc-ls-card-text">{item.description}</p> : null}
                  {item.priceNote ? <span className="pc-ls-price-note">{item.priceNote}</span> : null}
                  {item.linkLabel && itemHref ? (
                    <Link className="pc-ls-card-link" href={itemHref}>
                      <span>{item.linkLabel}</span>
                      <ArrowRight size={15} aria-hidden />
                    </Link>
                  ) : null}
                </article>
              );
            })}
          </div>

          {data.ctaLabel && ctaHref ? (
            <div style={{ marginTop: "2rem" }}>
              <ActionButton
                href={ctaHref}
                label={String(data.ctaLabel)}
                data={data}
                labelKey="ctaLabel"
                slot="second"
                icon={<ArrowRight size={16} aria-hidden />}
              />
            </div>
          ) : null}
        </div>
      </section>
    </SectionMark>
  );
}
