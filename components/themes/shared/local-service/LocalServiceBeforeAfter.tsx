"use client";

import React, { useState } from "react";
import { SectionMark, type LocalServiceSectionProps } from "./LocalServiceShared";

interface BeforeAfterItem {
  title?: string;
  category?: string;
  summary?: string;
  beforeImage?: string;
  beforeAlt?: string;
  afterImage?: string;
  afterAlt?: string;
}

function BeforeAfterCard({
  item,
  beforeLabel,
  afterLabel,
  splitLabel,
}: {
  item: BeforeAfterItem;
  beforeLabel: string;
  afterLabel: string;
  splitLabel: string;
}) {
  const [split, setSplit] = useState(50);
  const beforeSrc = String(item.beforeImage ?? "").trim();
  const afterSrc = String(item.afterImage ?? "").trim();
  const hasBoth = Boolean(beforeSrc && afterSrc);

  return (
    <article className="pc-ls-card">
      {beforeSrc || afterSrc ? (
        <div className="pc-ls-ba-frame">
          {afterSrc ? (
            <img className="pc-ls-ba-img" src={afterSrc} alt={String(item.afterAlt || item.title || afterLabel)} loading="lazy" />
          ) : null}
          {beforeSrc ? (
            <div
              className="pc-ls-ba-before-wrap"
              style={hasBoth ? { clipPath: `inset(0 ${100 - split}% 0 0)` } : undefined}
            >
              <img
                className="pc-ls-ba-img"
                src={beforeSrc}
                alt={String(item.beforeAlt || item.title || beforeLabel)}
                loading="lazy"
              />
            </div>
          ) : null}
          {hasBoth ? (
            <>
              <div className="pc-ls-ba-divider" style={{ left: `${split}%` }} aria-hidden />
              {split > 15 ? <span className="pc-ls-ba-tag pc-ls-ba-tag--before">{beforeLabel}</span> : null}
              {split < 85 ? <span className="pc-ls-ba-tag pc-ls-ba-tag--after">{afterLabel}</span> : null}
            </>
          ) : null}
        </div>
      ) : null}

      {hasBoth ? (
        <div className="pc-ls-ba-controls">
          <input
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-label={item.title ? `${item.title}: ${beforeLabel} / ${afterLabel}` : `${beforeLabel} / ${afterLabel}`}
            className="pc-ls-ba-range"
          />
          <div className="pc-ls-ba-modes">
            <button type="button" className="pc-ls-ba-mode-btn" aria-pressed={split === 100} onClick={() => setSplit(100)}>
              {beforeLabel}
            </button>
            <button type="button" className="pc-ls-ba-mode-btn" aria-pressed={split === 50} onClick={() => setSplit(50)}>
              {splitLabel}
            </button>
            <button type="button" className="pc-ls-ba-mode-btn" aria-pressed={split === 0} onClick={() => setSplit(0)}>
              {afterLabel}
            </button>
          </div>
        </div>
      ) : null}

      {item.category ? <span className="pc-ls-eyebrow" style={{ marginBottom: 0 }}>{item.category}</span> : null}
      {item.title ? <h3 className="pc-ls-card-title">{item.title}</h3> : null}
      {item.summary ? <p className="pc-ls-card-text">{item.summary}</p> : null}
    </article>
  );
}

export function LocalServiceBeforeAfter({
  data,
  isPreview,
  sectionId = "before_after",
  label,
  surface = false,
  className = "",
}: LocalServiceSectionProps) {
  if (data.enabled === false) return null;
  const items: BeforeAfterItem[] = Array.isArray(data.items) ? data.items : [];
  const beforeLabel = String(data.beforeLabel || "Before");
  const afterLabel = String(data.afterLabel || "After");
  const splitLabel = String(data.splitLabel || "50 / 50");

  return (
    <SectionMark sectionId={sectionId} label={label} isPreview={isPreview}>
      <section className={`pc-ls-section ${surface ? "pc-ls-section--surface" : ""} ${className}`.trim()}>
        <div className="pc-ls-inner">
          <div className="pc-ls-head">
            {data.eyebrow ? <p className="pc-ls-eyebrow">{data.eyebrow}</p> : null}
            {data.heading ? <h2 className="pc-ls-heading">{data.heading}</h2> : null}
            {data.intro ? <p className="pc-ls-intro">{data.intro}</p> : null}
          </div>

          <div className="pc-ls-grid pc-ls-grid--2">
            {items.map((item, i) => (
              <BeforeAfterCard key={i} item={item} beforeLabel={beforeLabel} afterLabel={afterLabel} splitLabel={splitLabel} />
            ))}
          </div>
        </div>
      </section>
    </SectionMark>
  );
}
