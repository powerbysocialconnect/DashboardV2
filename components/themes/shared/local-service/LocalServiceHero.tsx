"use client";

import React from "react";
import { ArrowRight, CheckCircle2, Phone } from "lucide-react";
import { ActionButton, resolveActionHref, SectionMark, telHref, type LocalServiceSectionProps } from "./LocalServiceShared";

export function LocalServiceHero({
  data,
  isPreview,
  sectionId = "hero",
  label,
  link,
  surface = false,
  className = "",
  fullBleed = false,
}: LocalServiceSectionProps & { fullBleed?: boolean }) {
  if (data.enabled === false) return null;
  const callHref = telHref(data.callPhone);
  const quoteHref = resolveActionHref(data.quoteUrl || "/contact", link);
  const badges: Array<{ label?: string; iconImage?: string }> = Array.isArray(data.trustBadges) ? data.trustBadges : [];
  const imageSrc = String(data.image ?? "").trim();

  return (
    <SectionMark sectionId={sectionId} label={label} isPreview={isPreview}>
      <section className={`pc-ls-section ${surface ? "pc-ls-section--surface" : ""} ${fullBleed ? "pc-ls-section--fullbleed" : ""} ${className}`.trim()}>
        <div className="pc-ls-inner">
          <div className="pc-ls-hero-grid">
            <div>
              {data.eyebrow ? <p className="pc-ls-eyebrow">{data.eyebrow}</p> : null}
              <h1 className="pc-ls-hero-title">
                {data.heading}
                {data.headingAccent ? (
                  <>
                    <br />
                    <span className="pc-ls-heading-accent">{data.headingAccent}</span>
                  </>
                ) : null}
              </h1>
              {data.intro ? <p className="pc-ls-intro">{data.intro}</p> : null}

              {(quoteHref && data.quoteLabel) || (callHref && data.callLabel) ? (
                <div className="pc-ls-hero-actions">
                  <ActionButton
                    href={quoteHref}
                    label={String(data.quoteLabel ?? "")}
                    data={data}
                    labelKey="quoteLabel"
                    slot="main"
                    icon={<ArrowRight size={17} aria-hidden />}
                  />
                  <ActionButton
                    href={callHref}
                    label={String(data.callLabel ?? "")}
                    data={data}
                    labelKey="callLabel"
                    slot="second"
                    icon={<Phone size={16} aria-hidden />}
                  />
                </div>
              ) : null}

              {badges.length > 0 ? (
                <ul className="pc-ls-trust-list">
                  {badges.map((b, i) => {
                    const text = String(b?.label ?? "").trim();
                    if (!text) return null;
                    return (
                      <li key={i} className="pc-ls-trust-item">
                        {b.iconImage ? (
                          <img src={b.iconImage} alt="" className="pc-ls-trust-img" />
                        ) : (
                          <CheckCircle2 size={16} aria-hidden />
                        )}
                        <span>{text}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>

            {imageSrc ? (
              <div className={`pc-ls-hero-media ${fullBleed ? "pc-ls-hero-media--fullbleed" : ""}`}>
                <img src={imageSrc} alt={String(data.imageAlt || data.heading || "")} />
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </SectionMark>
  );
}
