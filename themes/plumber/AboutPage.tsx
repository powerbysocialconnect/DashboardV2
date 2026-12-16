"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock3, Flame, ShieldCheck, ShowerHead, Wrench } from "lucide-react";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { ReviewsQuoteSection, TrustSection } from "./HomePage";
import { Mark } from "./parts";
import { usePlumber } from "./usePlumber";

const VALUE_ICONS = {
  check: Check,
  "clock-3": Clock3,
  wrench: Wrench,
} as Record<string, React.ComponentType<{ size?: number; className?: string }>>;

const TEAM_ICONS = {
  wrench: Wrench,
  flame: Flame,
  "shower-head": ShowerHead,
} as Record<string, React.ComponentType<{ size?: number; className?: string }>>;

export default function PlumberAboutPage() {
  const { content, link } = usePlumber();
  const ab = content.about_page ?? {};

  const quoteBtn = buttonColourProps(ab, "buttonLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const quoteHref = link(String(ab.buttonUrl || "/contact"));

  const values = (Array.isArray(ab.values) ? ab.values : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.title
  );
  const team = (Array.isArray(ab.team) ? ab.team : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.name
  );

  return (
    <>
      <Mark id="about_page">
        <section className="bp-hero-wrap bp-sp-hero">
          <div className="bp-wrap bp-sp-hero-grid">
            <div className="bp-sp-hero-copy">
              {ab.eyebrow ? <p className="bp-mono bp-sp-eyebrow">{String(ab.eyebrow)}</p> : null}
              {ab.heading ? <h1 className="bp-display bp-sp-title">{String(ab.heading)}</h1> : null}
              {ab.intro ? <p className="bp-sp-intro">{String(ab.intro)}</p> : null}
              {ab.buttonLabel && quoteHref ? (
                <div className="bp-sp-hero-actions">
                  <Link
                    href={quoteHref}
                    className={`bp-pill bp-pill--dark ${quoteBtn.className}`.trim()}
                    style={quoteBtn.style}
                  >
                    <span>{String(ab.buttonLabel)}</span>
                    <ArrowRight size={17} aria-hidden />
                  </Link>
                </div>
              ) : null}
            </div>

            <div className="bp-sp-hero-visual is-badge">
              <span className="bp-sp-hero-circle" aria-hidden="true">
                <ShieldCheck size={46} />
              </span>
            </div>
          </div>
        </section>

        <section className="bp-section bp-ab-story-section">
          <div className="bp-wrap bp-ab-story-grid">
            {ab.storyPhoto ? (
              <div className="bp-ab-story-media">
                <img
                  src={String(ab.storyPhoto)}
                  alt={String(ab.storyPhotoAlt || ab.storyHeading || "")}
                  className="bp-ab-story-photo"
                />
              </div>
            ) : null}
            <div className="bp-ab-story-copy">
              {ab.storyHeading ? <h2 className="bp-display bp-ab-h2">{String(ab.storyHeading)}</h2> : null}
              {ab.storyBody ? <p className="bp-ab-body">{String(ab.storyBody)}</p> : null}
            </div>
          </div>
        </section>

        {values.length > 0 ? (
          <section className="bp-section bp-ab-band">
            <div className="bp-wrap">
              {ab.valuesHeading ? <h2 className="bp-display bp-ab-h2">{String(ab.valuesHeading)}</h2> : null}
              <div className="bp-ab-three-col">
                {values.map((item: Record<string, unknown>, idx: number) => {
                  const Icon = VALUE_ICONS[String(item.icon || "check")] ?? Check;
                  return (
                    <div key={idx} className="bp-ab-icon-row">
                      <span className="bp-sd-icon-circle" aria-hidden="true">
                        <Icon size={16} />
                      </span>
                      <div>
                        <h3 className="bp-ab-item-title">{String(item.title)}</h3>
                        {item.text ? <p className="bp-ab-item-sub">{String(item.text)}</p> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {team.length > 0 ? (
          <section className="bp-section bp-ab-band">
            <div className="bp-wrap">
              {ab.teamHeading ? <h2 className="bp-display bp-ab-h2">{String(ab.teamHeading)}</h2> : null}
              <div className="bp-ab-three-col">
                {team.map((member: Record<string, unknown>, idx: number) => {
                  const Icon = TEAM_ICONS[String(member.icon || "wrench")] ?? Wrench;
                  return (
                    <div key={idx} className="bp-ab-icon-row">
                      <span className="bp-sd-icon-circle" aria-hidden="true">
                        <Icon size={16} />
                      </span>
                      <div>
                        <h3 className="bp-ab-item-title">{String(member.name)}</h3>
                        {member.role ? <p className="bp-ab-item-sub">{String(member.role)}</p> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {ab.areaHeading || ab.areaList || ab.areaPhoto ? (
          <section className="bp-section bp-ab-areas-section">
            <div className="bp-wrap bp-ab-areas-grid">
              <div className="bp-ab-areas-copy">
                {ab.areaHeading ? <h2 className="bp-display bp-ab-h2">{String(ab.areaHeading)}</h2> : null}
                {ab.areaList ? <p className="bp-ab-area-list">{String(ab.areaList)}</p> : null}
                {ab.areaNote ? <p className="bp-ab-item-sub">{String(ab.areaNote)}</p> : null}
              </div>
              {ab.areaPhoto ? (
                <div className="bp-ab-areas-map">
                  <img
                    src={String(ab.areaPhoto)}
                    alt={String(ab.areaPhotoAlt || ab.areaHeading || "")}
                    className="bp-ab-areas-img"
                  />
                </div>
              ) : null}
            </div>
          </section>
        ) : null}
      </Mark>

      <TrustSection />
      <ReviewsQuoteSection />
    </>
  );
}
