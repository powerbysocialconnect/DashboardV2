"use client";

import React from "react";
import { SectionMark, type LocalServiceSectionProps } from "./LocalServiceShared";

interface ProcessStepItem {
  stepNumber?: string;
  title?: string;
  description?: string;
}

export function LocalServiceProcess({
  data,
  isPreview,
  sectionId = "process",
  label,
  surface = true,
  className = "",
}: LocalServiceSectionProps) {
  if (data.enabled === false) return null;
  const items: ProcessStepItem[] = Array.isArray(data.items) ? data.items : [];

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
              const num = String(item.stepNumber ?? "").trim() || String(i + 1).padStart(2, "0");
              return (
                <article key={i} className="pc-ls-card">
                  <span className="pc-ls-step-num">{num}</span>
                  {item.title ? <h3 className="pc-ls-card-title">{item.title}</h3> : null}
                  {item.description ? <p className="pc-ls-card-text">{item.description}</p> : null}
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </SectionMark>
  );
}
