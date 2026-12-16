"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Phone } from "lucide-react";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { latestPostsView } from "@/lib/blog/latestPosts";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { Mark } from "./parts";
import { usePainter } from "./usePainter";

export default function HomePage({ order }: { order?: readonly unknown[] | null }) {
  const { content, posts, store, isPreview, link } = usePainter();
  const { themeCode } = useStorefront();
  const hero = content.hero ?? {};
  const latest = content.latest_posts ?? {};
  if (hero.enabled === false) return null;

  // Keep latestPostsView wired for blog-plan gating while Iris revises the Latest posts & middle frames.
  void latestPostsView({
    posts,
    setting: latest.limit,
    order: latest.order,
    chosen: latest.chosen,
    planName: store?.current_plan_name,
    isPreview,
    themeCode,
  });
  void order;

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
          <img src={hero.photo} alt={String(hero.photoAlt || hero.firstName || "")} className="ao-hero-bg" />
        ) : null}
        <div className="ao-hero-scrim" aria-hidden="true" />
        <div className="ao-hero-inner">
          <div className="ao-hero-content">
            {hero.eyebrow ? <p className="ao-mono">{hero.eyebrow}</p> : null}
            <h1 className="ao-hero-title">
              <span>{hero.firstName}</span>
              {hero.lastName ? (
                <>
                  <br />
                  <span>{hero.lastName}</span>
                </>
              ) : null}
            </h1>
            {hero.intro ? <p className="ao-hero-intro">{hero.intro}</p> : null}

            <div className="ao-hero-actions">
              {hero.buttonLabel && quoteHref ? (
                <Link
                  className={`ao-pill ao-pill--accent ${quoteBtn.className}`.trim()}
                  style={quoteBtn.style}
                  href={quoteHref}
                >
                  <span>{hero.buttonLabel}</span>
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
                  <span>{hero.callLabel}</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </Mark>
  );
}
