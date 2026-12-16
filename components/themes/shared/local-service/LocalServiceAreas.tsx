"use client";

import React from "react";
import { ArrowRight, MapPin } from "lucide-react";
import { ActionButton, resolveActionHref, SectionMark, type LocalServiceSectionProps } from "./LocalServiceShared";

interface AreaItem {
  name?: string;
  detail?: string;
}

export function LocalServiceAreas({
  data,
  isPreview,
  sectionId = "service_areas",
  label,
  link,
  surface = true,
  className = "",
}: LocalServiceSectionProps) {
  if (data.enabled === false) return null;
  const areas: AreaItem[] = Array.isArray(data.areas) ? data.areas : [];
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

          <div className="pc-ls-areas-grid">
            {areas.map((area, i) => (
              <div key={i} className="pc-ls-area-chip">
                <MapPin size={18} style={{ flexShrink: 0, marginTop: "2px" }} aria-hidden />
                <div>
                  {area.name ? <div style={{ fontWeight: 600, fontSize: "0.96rem" }}>{area.name}</div> : null}
                  {area.detail ? <div className="pc-ls-price-note">{area.detail}</div> : null}
                </div>
              </div>
            ))}
          </div>

          {data.note ? (
            <p className="pc-ls-intro" style={{ marginTop: "1.25rem", fontSize: "0.92rem" }}>
              {data.note}
            </p>
          ) : null}

          {data.ctaLabel && ctaHref ? (
            <div style={{ marginTop: "1.5rem" }}>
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
