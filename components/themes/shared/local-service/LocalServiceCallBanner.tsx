"use client";

import React from "react";
import { Clock, PhoneCall } from "lucide-react";
import { ActionButton, resolveActionHref, SectionMark, telHref, type LocalServiceSectionProps } from "./LocalServiceShared";

export function LocalServiceCallBanner({
  data,
  isPreview,
  sectionId = "call_banner",
  label,
  link,
  surface = false,
  className = "",
}: LocalServiceSectionProps) {
  if (data.enabled === false) return null;
  const phoneHref = telHref(data.phoneNumber);
  const actionHref = resolveActionHref(data.buttonUrl, link) || phoneHref;
  const buttonText = String(data.buttonLabel || data.phoneNumber || "").trim();

  return (
    <SectionMark sectionId={sectionId} label={label} isPreview={isPreview}>
      <section className={`pc-ls-section ${surface ? "pc-ls-section--surface" : ""} ${className}`.trim()}>
        <div className="pc-ls-inner">
          <div className="pc-ls-banner">
            <div>
              {data.eyebrow ? <p className="pc-ls-eyebrow">{data.eyebrow}</p> : null}
              {data.heading ? <h2 className="pc-ls-heading">{data.heading}</h2> : null}
              {data.description ? <p className="pc-ls-intro">{data.description}</p> : null}
            </div>

            <div className="pc-ls-banner-actions">
              {data.availability ? (
                <span className="pc-ls-banner-meta">
                  <Clock size={16} aria-hidden />
                  <span>{data.availability}</span>
                </span>
              ) : null}
              {data.phoneNumber && phoneHref ? (
                <a className="pc-ls-banner-meta" href={phoneHref} style={{ color: "inherit", textDecoration: "none" }}>
                  <PhoneCall size={16} aria-hidden />
                  <span>
                    {data.phoneLabel ? `${data.phoneLabel}: ` : ""}
                    {data.phoneNumber}
                  </span>
                </a>
              ) : null}
              <ActionButton
                href={actionHref}
                label={buttonText}
                data={data}
                labelKey="buttonLabel"
                slot="second"
                icon={<PhoneCall size={16} aria-hidden />}
              />
            </div>
          </div>
        </div>
      </section>
    </SectionMark>
  );
}
