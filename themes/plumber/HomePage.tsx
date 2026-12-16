"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock3,
  Droplets,
  Flame,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  ShowerHead,
  Star,
  Wrench,
} from "lucide-react";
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

const SERVICE_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean }>> = {
  wrench: Wrench,
  flame: Flame,
  "shower-head": ShowerHead,
  droplets: Droplets,
};

function ServicesSection() {
  const { content, link } = usePlumber();
  const s = content.services ?? {};
  if (s.enabled === false) return null;

  const items = (Array.isArray(s.items) ? s.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.title
  );
  const focalDesktop = String(s.photoFocalDesktop || "50% 50%");
  const focalMobile = String(s.photoFocalMobile || "50% 50%");

  return (
    <Mark id="services">
      <section className="bp-section">
        <div className="bp-wrap bp-services-grid">
          <div className="bp-services-media">
            {s.photo ? (
              <img
                src={String(s.photo)}
                alt={String(s.photoAlt || s.title || "")}
                className="bp-services-photo"
                style={
                  {
                    "--bp-focal-desktop": focalDesktop,
                    "--bp-focal-mobile": focalMobile,
                  } as React.CSSProperties
                }
              />
            ) : null}
          </div>

          <div className="bp-services-copy">
            {s.title ? (
              <h2 className="bp-display bp-h2 bp-h2--accent-chevron">
                <ChevronRight size={24} strokeWidth={3} className="bp-accent-chevron" aria-hidden />
                <span>{String(s.title)}</span>
              </h2>
            ) : null}
            {s.intro ? <p className="bp-section-intro">{String(s.intro)}</p> : null}

            {items.length > 0 ? (
              <div className="bp-service-badges">
                {items.map((item: Record<string, unknown>, idx: number) => {
                  const Icon = SERVICE_ICONS[String(item.icon || "wrench")] ?? Wrench;
                  const href = link(String(item.linkUrl || "/services"));
                  return (
                    <Link key={idx} href={href || "#"} className="bp-service-badge">
                      <span className="bp-service-circle" aria-hidden="true">
                        <Icon size={24} />
                      </span>
                      <span className="bp-service-label">{String(item.title)}</span>
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function WhyUsSection() {
  const { content, link } = usePlumber();
  const s = content.why_us ?? {};
  if (s.enabled === false) return null;

  const btn = buttonColourProps(s, "buttonLabel", "main", {
    bg: "var(--pc-accent)",
    fg: "var(--pc-accent-text)",
  });
  const primaryHref = link(String(s.buttonUrl || "/contact"));
  const secondaryHref = link(String(s.secondaryUrl || "/work"));
  const focalDesktop = String(s.photoFocalDesktop || "50% 50%");
  const focalMobile = String(s.photoFocalMobile || "50% 50%");

  return (
    <Mark id="why_us">
      <section className="bp-section">
        <div className="bp-wrap bp-why-grid">
          <div className="bp-why-copy">
            {s.title ? <h2 className="bp-display bp-h2">{String(s.title)}</h2> : null}
            {s.intro ? <p className="bp-section-intro">{String(s.intro)}</p> : null}

            {(s.buttonLabel && primaryHref) || (s.secondaryLabel && secondaryHref) ? (
              <div className="bp-why-actions">
                {s.buttonLabel && primaryHref ? (
                  <Link
                    href={primaryHref}
                    className={`bp-pill bp-pill--accent ${btn.className}`.trim()}
                    style={btn.style}
                  >
                    <span>{String(s.buttonLabel)}</span>
                    <ArrowRight size={17} aria-hidden />
                  </Link>
                ) : null}
                {s.secondaryLabel && secondaryHref ? (
                  <Link href={secondaryHref} className="bp-link-underline">
                    {String(s.secondaryLabel)}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="bp-why-media">
            {s.photo ? (
              <img
                src={String(s.photo)}
                alt={String(s.photoAlt || s.title || "")}
                className="bp-why-photo"
                style={
                  {
                    "--bp-focal-desktop": focalDesktop,
                    "--bp-focal-mobile": focalMobile,
                  } as React.CSSProperties
                }
              />
            ) : null}
            {secondaryHref ? (
              <Link
                href={secondaryHref}
                className="bp-why-badge"
                aria-label={String(s.secondaryLabel || "See our work")}
              >
                <ChevronRight size={20} strokeWidth={2.5} aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function ProjectsSection() {
  const { content, link } = usePlumber();
  const s = content.projects ?? {};
  if (s.enabled === false) return null;

  const items = (Array.isArray(s.items) ? s.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && (item.title || item.photo)
  );
  if (items.length === 0) return null;

  return (
    <Mark id="projects">
      <section className="bp-section">
        <div className="bp-wrap">
          {s.title ? <h2 className="bp-display bp-h2">{String(s.title)}</h2> : null}
          <div className="bp-projects-grid">
            {items.map((item: Record<string, unknown>, idx: number) => {
              const href = link(String(item.linkUrl || "/work"));
              const focalDesktop = String(item.photoFocalDesktop || "50% 50%");
              const focalMobile = String(item.photoFocalMobile || "50% 50%");
              return (
                <Link key={idx} href={href || "#"} className="bp-project-card">
                  <div className="bp-project-media">
                    {item.photo ? (
                      <img
                        src={String(item.photo)}
                        alt={String(item.photoAlt || item.title || "")}
                        className="bp-project-photo"
                        style={
                          {
                            "--bp-focal-desktop": focalDesktop,
                            "--bp-focal-mobile": focalMobile,
                          } as React.CSSProperties
                        }
                      />
                    ) : null}
                  </div>
                  <div className="bp-project-foot">
                    {item.title ? (
                      <h3 className="bp-display bp-project-title">{String(item.title)}</h3>
                    ) : null}
                    <ArrowRight size={16} className="bp-project-arrow" aria-hidden />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </Mark>
  );
}

function ProcessSection() {
  const { content } = usePlumber();
  const s = content.process ?? {};
  if (s.enabled === false) return null;

  const steps = (Array.isArray(s.steps) ? s.steps : []).filter(
    (step: Record<string, unknown>) => step && !step.hidden && (step.title || step.description)
  );
  if (steps.length === 0) return null;

  return (
    <Mark id="process">
      <section className="bp-section">
        <div className="bp-wrap">
          {s.title ? <h2 className="bp-display bp-h2">{String(s.title)}</h2> : null}
          <ol className="bp-steps-grid">
            {steps.map((step: Record<string, unknown>, idx: number) => (
              <li key={idx} className="bp-step-item">
                <span className="bp-step-num" aria-hidden="true">
                  {String(step.number || idx + 1)}
                </span>
                <div className="bp-step-body">
                  {step.title ? <h3 className="bp-display bp-step-title">{String(step.title)}</h3> : null}
                  {step.description ? <p className="bp-step-desc">{String(step.description)}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </Mark>
  );
}

function FaqSection() {
  const { content } = usePlumber();
  const s = content.faq ?? {};
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  if (s.enabled === false) return null;

  const items = (Array.isArray(s.items) ? s.items : []).filter(
    (item: Record<string, unknown>) => item && !item.hidden && item.question
  );
  if (items.length === 0) return null;

  return (
    <Mark id="faq">
      <section className="bp-section">
        <div className="bp-wrap">
          {s.title ? <h2 className="bp-display bp-h2">{String(s.title)}</h2> : null}
          <div className="bp-faq-list">
            {items.map((item: Record<string, unknown>, idx: number) => {
              const isOpen = openIdx === idx;
              return (
                <div key={idx} className="bp-faq-item">
                  <button
                    type="button"
                    className="bp-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                  >
                    <span>{String(item.question)}</span>
                    <span className="bp-faq-icon" aria-hidden="true">
                      {isOpen ? <Minus size={18} /> : <Plus size={18} />}
                    </span>
                  </button>
                  {isOpen && item.answer ? (
                    <div className="bp-faq-answer">
                      <p>{String(item.answer)}</p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </Mark>
  );
}

const SECTIONS: Partial<Record<HomePartId, React.ComponentType>> = {
  hero: HeroSection,
  trust: TrustSection,
  services: ServicesSection,
  why_us: WhyUsSection,
  projects: ProjectsSection,
  process: ProcessSection,
  faq: FaqSection,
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
