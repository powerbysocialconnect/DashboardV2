"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Check, Droplets, Phone, Wrench } from "lucide-react";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { FaqSection, ProcessSection, ReviewsQuoteSection } from "./HomePage";
import { Mark } from "./parts";
import { usePlumber } from "./usePlumber";

function slugifyService(value: unknown, fallbackIdx: number): string {
  const s = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return s || `service-${fallbackIdx + 1}`;
}

export default function PlumberServiceDetailPage({ serviceSlug }: { serviceSlug: string }) {
  const { content, link } = usePlumber();
  const svcs = content.services ?? {};
  const sd = content.service_detail ?? {};

  const items = (Array.isArray(svcs.items) ? svcs.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.title
  );

  const normalized = slugifyService(serviceSlug, 0);
  const service =
    items.find((item: Record<string, unknown>, idx: number) => {
      const s = slugifyService(item.slug || item.title, idx);
      return s === normalized;
    }) ?? items[0];

  const eyebrow = String(
    service?.detailEyebrow || (service?.title ? `SERVICES / ${String(service.title).toUpperCase()}` : "SERVICES")
  ).trim();
  const heading = String(service?.detailHeading || service?.title || "Plumbing services").trim();
  const intro = String(service?.detailIntro || "").trim();
  const heroPhoto = String(service?.detailPhoto || service?.photo || "").trim();
  const heroPhotoAlt = String(service?.detailPhotoAlt || service?.photoAlt || heading).trim();
  const heroFocalDesktop = String(service?.photoFocalDesktop || "50% 50%");
  const heroFocalMobile = String(service?.photoFocalMobile || "50% 50%");

  const callPhone = String(sd.callPhone ?? "").trim();
  const callDigits = callPhone.replace(/[^+\d]/g, "");
  const callHref = callDigits ? `tel:${callDigits}` : "";
  const callLabel = String(sd.callLabel || (callPhone ? `Call ${callPhone}` : "")).trim();

  const heroCallBtn = buttonColourProps(sd, "callLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const cardCallBtn = buttonColourProps(sd, "callLabel", "main", {
    bg: "var(--pc-accent)",
    fg: "var(--pc-accent-text)",
  });
  const quoteHref = link(String(sd.quoteUrl || "/contact"));

  const includedPoints = String(service?.includedPoints ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const signsPoints = String(service?.signsPoints ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const recentItems = (Array.isArray(sd.recentItems) ? sd.recentItems : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.title
  );
  const adviceItems = (Array.isArray(sd.adviceItems) ? sd.adviceItems : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.title
  );

  const callCardEyebrow = String(service?.callCardEyebrow || sd.callCardEyebrow || "").trim();
  const availabilityNote = String(sd.availabilityNote ?? "").trim();
  const hoursNote = String(sd.hoursNote ?? "").trim();

  const includedIcons = [Droplets, Wrench, Check];

  return (
    <>
      <Mark id="services">
        <section className="bp-hero-wrap bp-sd-hero">
          <div className="bp-wrap bp-sp-hero-grid">
            <div className="bp-sp-hero-copy">
              {eyebrow ? <p className="bp-mono bp-sp-eyebrow">{eyebrow}</p> : null}
              {heading ? <h1 className="bp-display bp-sp-title">{heading}</h1> : null}
              {intro ? <p className="bp-sp-intro">{intro}</p> : null}
              {callLabel && callHref ? (
                <div className="bp-sp-hero-actions">
                  <a
                    href={callHref}
                    className={`bp-pill bp-pill--dark ${heroCallBtn.className}`.trim()}
                    style={heroCallBtn.style}
                  >
                    <span>{callLabel}</span>
                    <Phone size={16} aria-hidden />
                  </a>
                </div>
              ) : null}
            </div>

            {heroPhoto ? (
              <div className="bp-sp-hero-visual has-photo">
                <img
                  src={heroPhoto}
                  alt={heroPhotoAlt}
                  className="bp-sp-hero-photo"
                  style={
                    {
                      "--bp-focal-desktop": heroFocalDesktop,
                      "--bp-focal-mobile": heroFocalMobile,
                    } as React.CSSProperties
                  }
                />
              </div>
            ) : null}
          </div>
        </section>
      </Mark>

      <Mark id="service_detail">
        <section className="bp-section bp-sd-overview-section">
          <div className="bp-wrap bp-sd-overview-grid">
            <div className="bp-sd-overview-main">
              {includedPoints.length > 0 ? (
                <div className="bp-sd-block">
                  {sd.includedHeading ? (
                    <h2 className="bp-display bp-sd-subhead">{String(sd.includedHeading)}</h2>
                  ) : null}
                  <ul className="bp-sd-included-list">
                    {includedPoints.map((point, idx) => {
                      const Icon = includedIcons[idx % includedIcons.length];
                      return (
                        <li key={idx} className="bp-sd-included-item">
                          <span className="bp-sd-icon-circle" aria-hidden="true">
                            <Icon size={16} />
                          </span>
                          <span>{point}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}

              {signsPoints.length > 0 ? (
                <div className="bp-sd-block">
                  {sd.signsHeading ? (
                    <h2 className="bp-display bp-sd-subhead">{String(sd.signsHeading)}</h2>
                  ) : null}
                  <ul className="bp-sd-signs-list">
                    {signsPoints.map((point, idx) => (
                      <li key={idx} className="bp-sd-signs-item">
                        <Check size={15} className="bp-sd-signs-check" aria-hidden />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <aside className="bp-sd-call-card">
              {callCardEyebrow ? <p className="bp-mono bp-sd-card-eyebrow">{callCardEyebrow}</p> : null}
              <div className="bp-sd-card-actions">
                {callLabel && callHref ? (
                  <a
                    href={callHref}
                    className={`bp-pill bp-pill--accent ${cardCallBtn.className}`.trim()}
                    style={cardCallBtn.style}
                  >
                    <span>{callLabel}</span>
                    <Phone size={16} aria-hidden />
                  </a>
                ) : null}
                {sd.quoteLabel && quoteHref ? (
                  <Link href={quoteHref} className="bp-pill bp-pill--outline-light">
                    <span>{String(sd.quoteLabel)}</span>
                    <ArrowRight size={16} aria-hidden />
                  </Link>
                ) : null}
              </div>
              {availabilityNote || hoursNote ? (
                <div className="bp-sd-card-meta">
                  {availabilityNote ? <p>{availabilityNote}</p> : null}
                  {hoursNote ? <p>{hoursNote}</p> : null}
                </div>
              ) : null}
            </aside>
          </div>
        </section>

        {recentItems.length > 0 ? (
          <section className="bp-section bp-sd-cards-section">
            <div className="bp-wrap">
              {sd.recentHeading ? <h2 className="bp-display bp-sd-sec-title">{String(sd.recentHeading)}</h2> : null}
              <div className="bp-sd-photo-row">
                {recentItems.map((item: Record<string, unknown>, idx: number) => {
                  const href = link(item.linkUrl);
                  const cardInner = (
                    <>
                      {item.photo ? (
                        <div className="bp-sd-photo-media">
                          <img
                            src={String(item.photo)}
                            alt={String(item.photoAlt || item.title || "")}
                            className="bp-sd-photo-img"
                          />
                        </div>
                      ) : null}
                      <h3 className="bp-display bp-sd-photo-title">{String(item.title)}</h3>
                    </>
                  );
                  return href ? (
                    <Link key={idx} href={href} className="bp-sd-photo-card">
                      {cardInner}
                    </Link>
                  ) : (
                    <div key={idx} className="bp-sd-photo-card bp-sd-photo-card--static">
                      {cardInner}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}
      </Mark>

      <ProcessSection />
      {Array.isArray(sd.faqItems) && sd.faqItems.length > 0 ? (
        <FaqSection
          markId="service_detail"
          override={{ enabled: sd.faqEnabled !== false, title: sd.faqHeading, items: sd.faqItems }}
        />
      ) : (
        <FaqSection />
      )}

      {adviceItems.length > 0 ? (
        <Mark id="service_detail">
          <section className="bp-section bp-sd-cards-section">
            <div className="bp-wrap">
              {sd.adviceHeading ? <h2 className="bp-display bp-sd-sec-title">{String(sd.adviceHeading)}</h2> : null}
              <div className="bp-sd-photo-row">
                {adviceItems.map((item: Record<string, unknown>, idx: number) => {
                  const href = link(item.linkUrl);
                  const cardInner = (
                    <>
                      {item.photo ? (
                        <div className="bp-sd-photo-media">
                          <img
                            src={String(item.photo)}
                            alt={String(item.photoAlt || item.title || "")}
                            className="bp-sd-photo-img"
                          />
                        </div>
                      ) : null}
                      <h3 className="bp-display bp-sd-photo-title">{String(item.title)}</h3>
                    </>
                  );
                  return href ? (
                    <Link key={idx} href={href} className="bp-sd-photo-card">
                      {cardInner}
                    </Link>
                  ) : (
                    <div key={idx} className="bp-sd-photo-card bp-sd-photo-card--static">
                      {cardInner}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </Mark>
      ) : null}

      <ReviewsQuoteSection />
    </>
  );
}
