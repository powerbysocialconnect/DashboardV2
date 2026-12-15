"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen, Mountain, Sunset, Waves } from "lucide-react";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { buttonColourProps, readButtonColour, type ButtonColourLook } from "@/lib/themes/buttonColours";
import theme from "./definition";
import { usePortfolio } from "./usePortfolio";

const LABELS: Record<string, string> = Object.fromEntries(theme.editableSections.map((s) => [s.id, s.label]));

type IconProps = { className?: string; "aria-hidden"?: boolean };
const stroke = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Brand marks are not part of the icon set, so they are drawn here. */
const Instagram = (props: IconProps) => (
  <svg {...stroke} {...props}>
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <path d="M17.5 6.5h.01" />
  </svg>
);
const Linkedin = (props: IconProps) => (
  <svg {...stroke} {...props}>
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2z" />
    <circle cx="4" cy="4" r="2" />
  </svg>
);

export const CLIENT_MARKS: Record<string, React.ComponentType<{ className?: string }>> = {
  mountain: Mountain,
  book: BookOpen,
  waves: Waves,
  sunset: Sunset,
};

const PILL_LOOKS: Record<"dark" | "accent", ButtonColourLook> = {
  dark: { bg: "var(--pc-text)", fg: "var(--pc-bg)" },
  accent: { bg: "var(--pc-accent)", fg: "var(--pc-accent-text)" },
};

/** The pill's button colour: accent pills are the main button, dark pills the second. */
export function pillColour(data: Record<string, unknown> | undefined, labelKey: string | undefined, tone: "dark" | "accent") {
  if (!data || !labelKey) return { className: "", style: undefined, dotStyle: undefined };
  const bc = buttonColourProps(data, labelKey, tone === "accent" ? "main" : "second", PILL_LOOKS[tone]);
  const custom = readButtonColour(data, labelKey).custom;
  return {
    className: ` ${bc.className}`,
    style: bc.style,
    // The little circle swaps the two colours so it stays visible on a custom fill.
    dotStyle: custom ? ({ "--pill-dot-bg": "var(--pc-bc-fg)", "--pill-dot-fg": "var(--pc-bc-bg)" } as React.CSSProperties) : undefined,
  };
}

export function Pill({
  href,
  label,
  tone = "dark",
  arrow = "up",
  data,
  labelKey,
}: {
  href: string;
  label: string;
  tone?: "dark" | "accent";
  arrow?: "up" | "right";
  /** Section settings and the label's key, so the owner's button colour applies. */
  data?: Record<string, unknown>;
  labelKey?: string;
}) {
  if (!href || !label) return null;
  const Arrow = arrow === "up" ? ArrowUpRight : ArrowRight;
  const colour = pillColour(data, labelKey, tone);
  return (
    <Link className={`pill pill-${tone}${colour.className}`} href={href} style={colour.style}>
      <span>{label}</span>
      <span className="pill-dot" style={colour.dotStyle}>
        <Arrow className="ic ic-sm" aria-hidden />
      </span>
    </Link>
  );
}

/** A picture, or a plain tinted block until the owner adds one. */
export function Photo({ src, alt, className = "" }: { src?: string; alt?: string; className?: string }) {
  return (
    <div className={`photo ${className}`}>
      {src ? <img src={src} alt={alt ?? ""} loading="lazy" /> : null}
    </div>
  );
}

/** Two-tone page or section heading. */
export function TwoTone({ first, second, tone = "tone2" }: { first?: string; second?: string; tone?: string }) {
  return (
    <>
      <span>{first}</span>
      {second ? (
        <>
          <br />
          <span className={tone}>{second}</span>
        </>
      ) : null}
    </>
  );
}

export function useSocials(urls?: { instagram?: unknown; linkedin?: unknown }) {
  const { content, store, isPreview } = usePortfolio();
  const footer = { instagramUrl: urls?.instagram ?? content.footer?.instagramUrl, linkedinUrl: urls?.linkedin ?? content.footer?.linkedinUrl };
  const saved = (store?.social_links ?? {}) as Record<string, string>;
  return [
    { key: "instagram", label: "Instagram", Icon: Instagram, url: String(footer.instagramUrl || saved.instagram || "") },
    { key: "linkedin", label: "LinkedIn", Icon: Linkedin, url: String(footer.linkedinUrl || saved.linkedin || "") },
  ].filter((s) => isPreview || /^https?:/i.test(s.url));
}

/** Click-to-edit in the editor preview: stamps the section's id on its first element. Live sites render it untouched. */
export function Mark({ id, children }: { id: string; children: React.ReactNode }) {
  const { isPreview } = usePortfolio();
  return (
    <EditorSectionMarker sectionId={id} label={LABELS[id]} isPreview={isPreview}>
      {children}
    </EditorSectionMarker>
  );
}

export function ContactBox() {
  const { content, link } = usePortfolio();
  const s = content.cta;
  if (s.enabled === false) return null;
  return (
    <Mark id="cta">
      <section className="cta-box">
        <div>
          <p className="label label-dark">{s.eyebrow}</p>
          <h2>
            {s.title}
            <br />
            {s.titleAccent}
          </h2>
        </div>
        <Pill href={link(s.buttonUrl)} label={s.buttonLabel} data={s} labelKey="buttonLabel" />
      </section>
    </Mark>
  );
}
