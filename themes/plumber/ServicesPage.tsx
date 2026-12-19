"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Check, Phone, Wrench } from "lucide-react";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { FaqSection, ProcessSection, ReviewsQuoteSection, SERVICE_ICONS } from "./HomePage";
import { TapRepairIcon } from "./icons";
import { Mark } from "./parts";
import { usePlumber } from "./usePlumber";

function serviceAnchorId(linkUrl: unknown, idx: number): string {
  const raw = String(linkUrl ?? "");
  const hash = raw.indexOf("#");
  if (hash >= 0 && raw.slice(hash + 1).trim()) return raw.slice(hash + 1).trim();
  return `service-${idx + 1}`;
}

export default function PlumberServicesPage() {
  const { content, link } = usePlumber();
  const sp = content.services_page ?? {};
  const svcs = content.services ?? {};

  const items = (Array.isArray(svcs.items) ? svcs.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.title
  );

  const quoteBtn = buttonColourProps(sp, "buttonLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const quoteHref = link(String(sp.buttonUrl || "/contact"));

  const stripBtn = buttonColourProps(sp, "stripButtonLabel", "main", {
    bg: "var(--pc-accent)",
    fg: "var(--pc-accent-text)",
  });
  const stripDigits = String(sp.stripPhone || content.header?.emergencyPhone || "").replace(/[^+\d]/g, "");
  const stripHref = stripDigits ? `tel:${stripDigits}` : "";

  const headerFocalDesktop = String(sp.photoFocalDesktop || "50% 50%");
  const headerFocalMobile = String(sp.photoFocalMobile || "50% 50%");

  return (
    <>
      <Mark id="services_page">
        <section className="bp-hero-wrap bp-sp-hero">
          <div className="bp-wrap bp-sp-hero-grid">
            <div className="bp-sp-hero-copy">
              {sp.eyebrow ? <p className="bp-mono bp-sp-eyebrow">{String(sp.eyebrow)}</p> : null}
              {sp.heading ? <h1 className="bp-display bp-sp-title">{String(sp.heading)}</h1> : null}
              {sp.intro ? <p className="bp-sp-intro">{String(sp.intro)}</p> : null}
              {sp.buttonLabel && quoteHref ? (
                <div className="bp-sp-hero-actions">
                  <Link
                    href={quoteHref}
                    className={`bp-pill bp-pill--dark ${quoteBtn.className}`.trim()}
                    style={quoteBtn.style}
                  >
                    <span>{String(sp.buttonLabel)}</span>
                    <ArrowRight size={17} aria-hidden />
                  </Link>
                </div>
              ) : null}
            </div>

            <div className={`bp-sp-hero-visual ${sp.photo ? "has-photo" : "is-badge"}`}>
              {sp.photo ? (
                <img
                  src={String(sp.photo)}
                  alt={String(sp.photoAlt || sp.heading || "")}
                  className="bp-sp-hero-photo"
                  style={
                    {
                      "--bp-focal-desktop": headerFocalDesktop,
                      "--bp-focal-mobile": headerFocalMobile,
                    } as React.CSSProperties
                  }
                />
              ) : (
                <span className="bp-sp-hero-circle" aria-hidden="true">
                  <Wrench size={46} />
                </span>
              )}
            </div>
          </div>
        </section>
      </Mark>

      <Mark id="services">
        <section className="bp-section bp-sp-cards-section">
          <div className="bp-wrap">
            <div className="bp-sp-cards-grid">
              {items.map((item: Record<string, unknown>, idx: number) => {
                const Icon = SERVICE_ICONS[String(item.icon || "tap")] ?? TapRepairIcon;
                const features = String(item.features ?? "")
                  .split(/\r?\n/)
                  .map((line) => line.trim())
                  .filter(Boolean);
                const href = link(String(item.linkUrl || "/contact"));
                const anchorId = serviceAnchorId(item.linkUrl, idx);
                const focalDesktop = String(item.photoFocalDesktop || "50% 50%");
                const focalMobile = String(item.photoFocalMobile || "50% 50%");

                return (
                  <article key={idx} id={anchorId} className="bp-sp-card">
                    <div className="bp-sp-card-media">
                      {item.photo ? (
                        <img
                          src={String(item.photo)}
                          alt={String(item.photoAlt || item.title || "")}
                          className="bp-sp-card-photo"
                          style={
                            {
                              "--bp-focal-desktop": focalDesktop,
                              "--bp-focal-mobile": focalMobile,
                            } as React.CSSProperties
                          }
                        />
                      ) : null}
                    </div>

                    <div className="bp-sp-card-body">
                      <span className="bp-sp-card-badge" aria-hidden="true">
                        <Icon size={28} />
                      </span>
                      <h2 className="bp-display bp-sp-card-title">{String(item.title)}</h2>
                      {features.length > 0 ? (
                        <ul className="bp-sp-card-list">
                          {features.map((feat, fIdx) => (
                            <li key={fIdx}>
                              <Check size={14} className="bp-sp-check" aria-hidden />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {item.buttonLabel && href ? (
                        <div className="bp-sp-card-cta">
                          <Link href={href} className="bp-pill bp-pill--dark">
                            <span>{String(item.buttonLabel)}</span>
                            <ArrowRight size={16} aria-hidden />
                          </Link>
                        </div>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>

            {sp.stripTitle || (sp.stripButtonLabel && stripHref) ? (
              <div className="bp-sp-strip">
                {sp.stripTitle ? <h2 className="bp-display bp-sp-strip-title">{String(sp.stripTitle)}</h2> : null}
                {sp.stripButtonLabel && stripHref ? (
                  <a
                    href={stripHref}
                    className={`bp-pill bp-pill--accent ${stripBtn.className}`.trim()}
                    style={stripBtn.style}
                  >
                    <span>{String(sp.stripButtonLabel)}</span>
                    <Phone size={16} aria-hidden />
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      </Mark>

      <ProcessSection />
      <FaqSection />
      <ReviewsQuoteSection />
    </>
  );
}
