"use client";

import React from "react";
import { Quote, Star } from "lucide-react";
import { SectionMark, type LocalServiceSectionProps } from "./LocalServiceShared";

interface ReviewItem {
  quote?: string;
  author?: string;
  location?: string;
  rating?: number;
}

export function LocalServiceReviews({
  data,
  isPreview,
  sectionId = "reviews",
  label,
  surface = false,
  className = "",
}: LocalServiceSectionProps) {
  if (data.enabled === false) return null;
  const items: ReviewItem[] = Array.isArray(data.items) ? data.items : [];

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
              const stars = Math.max(0, Math.min(5, Math.round(Number(item.rating ?? 0))));
              return (
                <article key={i} className="pc-ls-card">
                  {stars > 0 ? (
                    <div className="pc-ls-stars" aria-label={`${stars} out of 5`}>
                      {Array.from({ length: stars }).map((_, idx) => (
                        <Star key={idx} size={16} fill="currentColor" aria-hidden />
                      ))}
                    </div>
                  ) : (
                    <Quote size={18} aria-hidden />
                  )}
                  {item.quote ? <p className="pc-ls-card-text">“{item.quote}”</p> : null}
                  <div style={{ marginTop: "auto" }}>
                    {item.author ? <div className="pc-ls-card-title" style={{ fontSize: "0.98rem" }}>{item.author}</div> : null}
                    {item.location ? <div className="pc-ls-price-note">{item.location}</div> : null}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </SectionMark>
  );
}
