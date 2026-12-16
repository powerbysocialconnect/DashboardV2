"use client";

import React from "react";
import { Phone } from "lucide-react";
import { buttonColourProps } from "@/lib/themes/buttonColours";
import { homePartOrder, type HomePartId } from "./homeOrder";
import { Mark } from "./parts";
import LatestPostsBand from "./LatestPostsBand";
import { usePlumber } from "./usePlumber";

function HeroSection() {
  const { content } = usePlumber();
  const hero = content.hero ?? {};
  if (hero.enabled === false) return null;

  const callBtn = buttonColourProps(hero, "callLabel", "second", {
    bg: "var(--pc-text)",
    fg: "var(--pc-bg)",
  });
  const callDigits = String(hero.callPhone ?? "").replace(/[^+\d]/g, "");
  const callHref = callDigits ? `tel:${callDigits}` : "";

  const focalDesktop = String(hero.photoFocalDesktop || "100% 50%");
  const focalMobile = String(hero.photoFocalMobile || "90% 50%");

  return (
    <Mark id="hero">
      <section className="bp-hero-wrap">
        <div className="bp-hero-card">
          <div className="bp-hero-copy">
            {hero.eyebrow ? <p className="bp-mono bp-hero-eyebrow">{String(hero.eyebrow)}</p> : null}
            <h1 className="bp-display bp-hero-title">{String(hero.heading ?? "")}</h1>
            {hero.intro ? <p className="bp-hero-intro">{String(hero.intro)}</p> : null}
            {hero.callLabel && callHref ? (
              <div className="bp-hero-actions">
                <a
                  className={`bp-pill bp-pill--dark ${callBtn.className}`.trim()}
                  style={callBtn.style}
                  href={callHref}
                >
                  <span>{String(hero.callLabel)}</span>
                  <Phone size={18} aria-hidden />
                </a>
              </div>
            ) : null}
          </div>
          <div className="bp-hero-media">
            {hero.photo ? (
              <img
                src={String(hero.photo)}
                alt={String(hero.photoAlt || hero.heading || "")}
                className="bp-hero-photo"
                style={
                  {
                    "--bp-focal-desktop": focalDesktop,
                    "--bp-focal-mobile": focalMobile,
                  } as React.CSSProperties
                }
              />
            ) : null}
          </div>
        </div>
      </section>
    </Mark>
  );
}

const SECTIONS: Partial<Record<HomePartId, React.ComponentType>> = {
  hero: HeroSection,
  latest_posts: LatestPostsBand,
};

export default function PlumberHomePage({ order }: { order?: unknown[] }) {
  const parts = homePartOrder(order);
  return (
    <>
      {parts.map((id) => {
        const Comp = SECTIONS[id];
        return Comp ? <Comp key={id} /> : null;
      })}
    </>
  );
}
