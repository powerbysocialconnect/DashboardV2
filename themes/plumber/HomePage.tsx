"use client";

import React from "react";
import { Check, Clock3, MapPin, Phone, ShieldCheck, Star } from "lucide-react";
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

const TRUST_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean }>> = {
  "shield-check": ShieldCheck,
  star: Star,
  "clock-3": Clock3,
  check: Check,
  phone: Phone,
  "map-pin": MapPin,
};

function TrustSection() {
  const { content } = usePlumber();
  const s = content.trust ?? {};
  if (s.enabled === false) return null;

  const items = (Array.isArray(s.items) ? s.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && (item.title || item.subtitle)
  );
  if (items.length === 0) return null;

  return (
    <Mark id="trust">
      <section className="bp-trust" aria-label="Key assurances">
        <div className="bp-wrap">
          <ul className="bp-trust-grid">
            {items.map((item: Record<string, unknown>, idx: number) => {
              const Icon = TRUST_ICONS[String(item.icon || "check")] ?? Check;
              return (
                <li key={idx} className="bp-trust-item">
                  <span className="bp-trust-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <div className="bp-trust-copy">
                    {item.title ? <p className="bp-trust-title">{String(item.title)}</p> : null}
                    {item.subtitle ? <p className="bp-trust-sub">{String(item.subtitle)}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </Mark>
  );
}

const SECTIONS: Partial<Record<HomePartId, React.ComponentType>> = {
  hero: HeroSection,
  trust: TrustSection,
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
