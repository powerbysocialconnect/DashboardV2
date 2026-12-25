"use client";

import React, { useState } from "react";
import { isBookPath } from "@/lib/bookings/live";
import Link from "next/link";
import { ArrowRight, Minus, Phone, Plus, Star } from "lucide-react";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { homePartOrder, type HomePartId } from "./homeOrder";
import { Mark } from "./parts";
import LatestPostsBand from "./LatestPostsBand";
import CtaBand from "./CtaBand";
import { usePainter } from "./usePainter";

type AnyItem = Record<string, unknown>;

const asList = (v: unknown): AnyItem[] => (Array.isArray(v) ? (v as AnyItem[]) : []);
const isFlag = (v: unknown): boolean => v === true || v === "true";

function HeroSection() {
  const { content, link } = usePainter();
  const hero = content.hero ?? {};
  if (hero.enabled === false) return null;

  const quoteBtn = buttonColourProps(hero, "buttonLabel", "main", {
    bg: "var(--pc-accent)",
    fg: "var(--pc-accent-text)",
  });
  const callBtn = buttonColourProps(hero, "callLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });

  const quoteHref = link(String(hero.buttonUrl || "/contact"));
  const callDigits = String(hero.callPhone ?? "").replace(/[^+\d]/g, "");
  const callHref = callDigits ? `tel:${callDigits}` : "";

  return (
    <Mark id="hero">
      <section className="ao-hero">
        {hero.photo ? (
          <img src={String(hero.photo)} alt={String(hero.photoAlt || hero.firstName || "")} className="ao-hero-bg" />
        ) : null}
        <div className="ao-hero-scrim" aria-hidden="true" />
        <div className="ao-hero-inner">
          <div className="ao-hero-content">
            {hero.eyebrow ? <p className="ao-mono">{String(hero.eyebrow)}</p> : null}
            <h1 className="ao-hero-title">
              <span>{String(hero.firstName ?? "")}</span>
              {hero.lastName ? (
                <>
                  <br />
                  <span>{String(hero.lastName)}</span>
                </>
              ) : null}
            </h1>
            {hero.intro ? <p className="ao-hero-intro">{String(hero.intro)}</p> : null}

            <div className="ao-hero-actions">
              {hero.buttonLabel && quoteHref ? (
                <Link
                  className={`ao-pill ao-pill--accent ${quoteBtn.className}`.trim()}
                  style={quoteBtn.style}
                  href={quoteHref}
                >
                  <span>{String(hero.buttonLabel)}</span>
                  <ArrowRight size={16} aria-hidden />
                </Link>
              ) : null}
              {hero.callLabel && callHref ? (
                <a
                  className={`ao-pill ao-pill--dark ${callBtn.className}`.trim()}
                  style={callBtn.style}
                  href={callHref}
                >
                  <Phone size={15} aria-hidden />
                  <span>{String(hero.callLabel)}</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </Mark>
  );
}

function TrustSection() {
  const { content, isPreview } = usePainter();
  const s = content.trust ?? {};
  if (s.enabled === false) return null;

  const items = asList(s.items).filter((item) => isPreview || !isFlag(item.claim));
  if (items.length === 0) return null;

  return (
    <Mark id="trust">
      <section className="ao-band-soft ao-trust">
        <div className="ao-wrap ao-trust-grid">
          {items.map((item, idx) => (
            <div key={`${String(item.title ?? "")}-${idx}`} className="ao-trust-item">
              <p className="ao-trust-title">{String(item.title ?? "")}</p>
              {item.subtitle ? <p className="ao-trust-sub">{String(item.subtitle)}</p> : null}
            </div>
          ))}
        </div>
      </section>
    </Mark>
  );
}

/** A card whose /book link is off right now has no link; every other card keeps its own. */
function cardHref(link: (raw: string) => string, raw: unknown, fallback: string): string {
  const value = String(raw || fallback);
  return link(value) || (isBookPath(value) ? "" : "#");
}

function PhotoCard({ href, children }: { href: string; children: React.ReactNode }) {
  return href ? (
    <Link href={href} className="ao-photo-card">
      {children}
    </Link>
  ) : (
    <div className="ao-photo-card">{children}</div>
  );
}

function ServicesSection() {
  const { content, link } = usePainter();
  const s = content.services ?? {};
  if (s.enabled === false) return null;

  const items = asList(s.items);
  if (items.length === 0) return null;

  return (
    <Mark id="services">
      <section className="ao-section">
        <div className="ao-wrap">
          {s.eyebrow ? <p className="ao-mono">{String(s.eyebrow)}</p> : null}
          {s.title ? <h2 className="ao-display ao-h2">{String(s.title)}</h2> : null}

          <div className="ao-grid-3">
            {items.map((item, idx) => {
              const href = cardHref(link, item.linkUrl, "/services");
              const title = String(item.title ?? "");
              return (
                <PhotoCard key={`${title}-${idx}`} href={href}>
                  <div className="ao-card-media">
                    {item.photo ? (
                      <img src={String(item.photo)} alt={String(item.photoAlt || title)} loading="lazy" />
                    ) : null}
                  </div>
                  <h3 className="ao-display ao-card-title">{title}</h3>
                  <div className="ao-card-foot">
                    <p className="ao-card-desc">{String(item.description ?? "")}</p>
                    <ArrowRight size={16} className="ao-card-arrow" aria-hidden />
                  </div>
                </PhotoCard>
              );
            })}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function FeaturedSection() {
  const { content, link } = usePainter();
  const s = content.featured ?? {};
  if (s.enabled === false) return null;

  const btn = buttonColourProps(s, "buttonLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const href = link(String(s.buttonUrl || "/work"));

  return (
    <Mark id="featured">
      <section className="ao-section ao-section--tight-top">
        <div className="ao-wrap ao-split">
          <div className="ao-split-media">
            {s.photo ? (
              <img src={String(s.photo)} alt={String(s.photoAlt || s.title || "")} loading="lazy" />
            ) : null}
          </div>
          <div className="ao-split-body">
            {s.title ? <h2 className="ao-display ao-h2">{String(s.title)}</h2> : null}
            {s.body ? <p className="ao-split-text">{String(s.body)}</p> : null}
            {s.buttonLabel && href ? (
              <Link className={`ao-pill ao-pill--dark ${btn.className}`.trim()} style={btn.style} href={href}>
                <span>{String(s.buttonLabel)}</span>
                <ArrowRight size={16} aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function RecentProjectsSection() {
  const { content, isPreview, link } = usePainter();
  const s = content.recent_projects ?? {};
  if (s.enabled === false) return null;

  const items = asList(s.items)
    .filter((item) => isPreview || !isFlag(item.isDemo))
    .slice(0, 3);
  if (items.length === 0) return null;

  return (
    <Mark id="recent_projects">
      <section className="ao-section">
        <div className="ao-wrap">
          {s.title ? <h2 className="ao-display ao-h2">{String(s.title)}</h2> : null}

          <div className="ao-grid-3">
            {items.map((item, idx) => {
              const href = cardHref(link, item.linkUrl, "/work");
              const title = String(item.title ?? "");
              return (
                <PhotoCard key={`${title}-${idx}`} href={href}>
                  <div className="ao-card-media">
                    {item.photo ? (
                      <img src={String(item.photo)} alt={String(item.photoAlt || title)} loading="lazy" />
                    ) : null}
                  </div>
                  <h3 className="ao-display ao-card-title">{title}</h3>
                  <div className="ao-card-foot">
                    <p className="ao-card-desc">{String(item.description ?? "")}</p>
                    <ArrowRight size={16} className="ao-card-arrow" aria-hidden />
                  </div>
                </PhotoCard>
              );
            })}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function ProcessSection() {
  const { content } = usePainter();
  const s = content.process ?? {};
  if (s.enabled === false) return null;

  const items = asList(s.items);
  if (items.length === 0) return null;

  return (
    <Mark id="process">
      <section className="ao-section">
        <div className="ao-wrap">
          {s.title ? <h2 className="ao-display ao-h2">{String(s.title)}</h2> : null}

          <div className="ao-grid-3 ao-grid-3--cards">
            {items.map((item, idx) => (
              <div key={`${String(item.title ?? "")}-${idx}`} className="ao-soft-card">
                {item.stepLabel ? <p className="ao-mono ao-step-label">{String(item.stepLabel)}</p> : null}
                <h3 className="ao-display ao-card-title">{String(item.title ?? "")}</h3>
                {item.description ? <p className="ao-card-desc">{String(item.description)}</p> : null}
              </div>
            ))}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function StarRow({ count }: { count: number }) {
  const n = Math.min(5, Math.max(1, Math.round(count)));
  return (
    <span className="ao-stars" aria-label={`${n} out of 5 stars`}>
      {Array.from({ length: n }, (_, i) => (
        <Star key={i} size={13} fill="currentColor" strokeWidth={0} aria-hidden />
      ))}
    </span>
  );
}

function ReviewsSection() {
  const { content, isPreview } = usePainter();
  const s = content.reviews ?? {};
  if (s.enabled === false) return null;

  const items = asList(s.items).filter((item) => isPreview || !isFlag(item.isDemo));
  if (items.length === 0) return null;

  const liveCount = items.filter((item) => !isFlag(item.isDemo)).length;
  const summaryText = isPreview
    ? String(s.summaryText ?? "")
    : liveCount > 0
      ? `${liveCount} customer ${liveCount === 1 ? "review" : "reviews"}`
      : "";

  return (
    <Mark id="reviews">
      <section className="ao-section">
        <div className="ao-wrap">
          {s.title ? <h2 className="ao-display ao-h2">{String(s.title)}</h2> : null}
          {summaryText ? (
            <div className="ao-reviews-summary">
              <StarRow count={5} />
              <span>{summaryText}</span>
            </div>
          ) : null}

          <div className="ao-grid-3 ao-grid-3--cards">
            {items.map((item, idx) => {
              const rating = Number(item.rating ?? 5) || 5;
              const byline = [item.author, item.location].filter(Boolean).join(" · ");
              return (
                <article key={`${String(item.author ?? "")}-${idx}`} className="ao-soft-card ao-review-card">
                  <StarRow count={rating} />
                  <p className="ao-review-quote">“{String(item.quote ?? "")}”</p>
                  {byline ? <p className="ao-mono ao-review-byline">{byline}</p> : null}
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function FaqSection() {
  const { content } = usePainter();
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const s = content.faq ?? {};
  if (s.enabled === false) return null;

  const items = asList(s.items).filter((item) => String(item.question ?? "").trim() && String(item.answer ?? "").trim());
  if (items.length === 0) return null;

  return (
    <Mark id="faq">
      <section className="ao-section">
        <div className="ao-wrap">
          {s.title ? <h2 className="ao-display ao-h2">{String(s.title)}</h2> : null}

          <div className="ao-faq-list">
            {items.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div key={`${String(item.question ?? "")}-${idx}`} className="ao-faq-item">
                  <button
                    type="button"
                    className="ao-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                  >
                    <span>{String(item.question ?? "")}</span>
                    {isOpen ? <Minus size={18} aria-hidden /> : <Plus size={18} aria-hidden />}
                  </button>
                  {isOpen && item.answer ? <p className="ao-faq-answer">{String(item.answer)}</p> : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function AreasSection() {
  const { content, link } = usePainter();
  const s = content.areas ?? {};
  if (s.enabled === false) return null;

  const btn = buttonColourProps(s, "buttonLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const href = link(String(s.buttonUrl || "/contact"));

  return (
    <Mark id="areas">
      <section className="ao-band-soft ao-areas-band">
        <div className="ao-wrap ao-areas-row">
          <div className="ao-areas-copy">
            {s.title ? <h2 className="ao-display ao-h2">{String(s.title)}</h2> : null}
            {s.body ? <p className="ao-areas-body">{String(s.body)}</p> : null}
          </div>
          {s.buttonLabel && href ? (
            <Link className={`ao-pill ao-pill--dark ${btn.className}`.trim()} style={btn.style} href={href}>
              <span>{String(s.buttonLabel)}</span>
              <ArrowRight size={16} aria-hidden />
            </Link>
          ) : null}
        </div>
      </section>
    </Mark>
  );
}

const SECTIONS: Record<HomePartId, () => React.ReactNode> = {
  hero: () => <HeroSection />,
  trust: () => <TrustSection />,
  services: () => <ServicesSection />,
  featured: () => <FeaturedSection />,
  recent_projects: () => <RecentProjectsSection />,
  process: () => <ProcessSection />,
  reviews: () => <ReviewsSection />,
  faq: () => <FaqSection />,
  areas: () => <AreasSection />,
  latest_posts: () => <LatestPostsBand />,
  cta: () => <CtaBand />,
};

export default function HomePage({ order }: { order?: readonly unknown[] | null }) {
  const partIds = homePartOrder(order);
  return (
    <>
      {partIds.map((id) => (
        <React.Fragment key={id}>{SECTIONS[id]()}</React.Fragment>
      ))}
    </>
  );
}
