"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { buttonColourProps } from "@/lib/themes/buttonColours";

export interface HeroEditorialProps {
  settings?: Record<string, any>;
}

/** Where the picture is anchored when the frame crops it (phones crop the sides). */
const FOCUS_POSITIONS: Record<string, string> = {
  left: "22% center",
  center: "50% center",
  right: "78% center",
};

/** Dark layer strength [top, middle, bottom] in percent. The text sits in the middle, so it gets a real scrim. */
const DARKNESS = [36, 38, 68] as const;

/**
 * Pictures: the demo photos are the starting point of every store (the owner can
 * replace them). Words: a live store gets plain, true defaults; the richer demo
 * headlines show only in the demo and the editor preview.
 */
const BANNER_DEFAULTS: Record<
  string,
  { image: string; live: { eyebrow: string; heading: string; cta: string }; demo: { eyebrow: string; heading: string; cta: string } }
> = {
  hero: {
    image: "/themes/northform/legacy-campaign.webp",
    live: { eyebrow: "", heading: "The new collection", cta: "Shop all" },
    demo: { eyebrow: "The new collection", heading: "The Legacy Capsule", cta: "Shop all" },
  },
  campaign_banner_2: {
    image: "/themes/northform/lookbook-campaign.webp",
    live: { eyebrow: "", heading: "Explore the collection", cta: "Shop all" },
    demo: { eyebrow: "The lookbook", heading: "Field notes", cta: "Explore the edit" },
  },
  campaign_banner_3: {
    image: "/themes/northform/creator-campaign.webp",
    live: { eyebrow: "", heading: "New season", cta: "Shop all" },
    demo: { eyebrow: "Independent spirit, always", heading: "Creator's Club Vol. 3", cta: "Discover the collection" },
  },
};
/**
 * Sample words count as "not set" too, so older saved defaults and the demo words
 * are replaced by the right sample for the place. Known limit: an owner who types
 * exactly one of these words gets the sample swapped in for it.
 */
const NEUTRAL_DEFAULTS = [
  "New arrivals", "Shop the collection", "The new collection", "Shop all",
  "Explore the collection", "New season", "The Legacy Capsule", "Field notes",
  "Creator's Club Vol. 3", "The lookbook", "Independent spirit, always",
  "Explore the edit", "Discover the collection",
];

export default function HeroEditorial({ settings = {} }: HeroEditorialProps) {
  const getStoreLink = useStoreLink();
  const { isPreview } = useStorefront();
  const banner = BANNER_DEFAULTS[String(settings.id)];
  const demo = banner ? { ...(isPreview ? banner.demo : banner.live), image: banner.image } : undefined;
  const isUnset = (value: unknown) => !value || NEUTRAL_DEFAULTS.includes(String(value));
  const rawHeading = settings.overlayHeading ?? settings.heading ?? "";
  const rawEyebrow = settings.eyebrow ?? "";
  const rawSub = settings.overlaySubheading ?? settings.subheading ?? "";
  const rawCta = settings.ctaLabel ?? settings.button_text ?? "";
  const rawImage = settings.desktopImage ?? settings.background_image_url;
  const heading = demo && isUnset(rawHeading) ? demo.heading : rawHeading;
  const eyebrow = demo && isUnset(rawEyebrow) ? demo.eyebrow : rawEyebrow;
  const subheading = rawSub;
  const ctaLabel = demo && isUnset(rawCta) ? demo.cta : rawCta;
  const ctaLink = settings.ctaLink ?? settings.button_url ?? "/collections/all";
  const desktopImage = demo && !rawImage ? demo.image : rawImage;
  const mobileImage = settings.mobileImage || desktopImage;
  const hasImage = Boolean(desktopImage || mobileImage);
  // This button's own colour choice; without one it keeps its look on or off a photo.
  const ctaColour = buttonColourProps(settings, "ctaLabel", "main", hasImage ? { bg: "var(--pc-bg)", fg: "var(--pc-text)" } : { bg: "var(--pc-accent)", fg: "var(--pc-accent-text)" });
  const focus = FOCUS_POSITIONS[String(settings.focusPoint)] ?? FOCUS_POSITIONS.center;
  const [topA, midA, bottomA] = DARKNESS;

  const resolvedLink = ctaLink.startsWith("http")
    ? ctaLink
    : getStoreLink(ctaLink);

  return (
    <section
      className={cn(
        "relative w-full overflow-hidden flex items-center justify-center border-b border-[var(--pc-border)]",
        hasImage
          ? "h-[76svh] min-h-[540px] max-h-[820px] bg-[var(--pc-text)]"
          : "py-20 md:py-28 bg-[var(--pc-surface)]"
      )}
    >
      {hasImage ? (
        <div className="absolute inset-0 z-0">
          {desktopImage && (
            <img
              src={desktopImage}
              alt={heading || ""}
              className={cn(
                "w-full h-full object-cover",
                mobileImage && mobileImage !== desktopImage ? "hidden md:block" : "block"
              )}
              style={{ objectPosition: focus }}
            />
          )}
          {mobileImage && mobileImage !== desktopImage && (
            <img
              src={mobileImage}
              alt={heading || ""}
              className="w-full h-full object-cover md:hidden"
              style={{ objectPosition: focus }}
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background:
                `linear-gradient(180deg, color-mix(in srgb, var(--pc-text) ${topA}%, transparent), color-mix(in srgb, var(--pc-text) ${midA}%, transparent) 45%, color-mix(in srgb, var(--pc-text) ${bottomA}%, transparent))`,
            }}
          />
        </div>
      ) : (
        <div
          className="absolute inset-0 z-0"
          style={{
            background:
              "radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--pc-text) 6%, var(--pc-surface)), var(--pc-surface))",
          }}
        />
      )}

      <div
        className={cn(
          "relative z-10 max-w-4xl mx-auto px-6 text-center",
          hasImage ? "text-[var(--pc-bg)]" : "text-[var(--pc-text)]"
        )}
      >
        {eyebrow && (
          <p
            data-editor-field={isPreview ? "eyebrow" : undefined}
            className={cn(
              "text-[10px] md:text-[11px] uppercase tracking-[0.18em] mb-4",
              hasImage ? "opacity-100 [text-shadow:0_1px_8px_rgba(0,0,0,0.45)]" : "text-[var(--pc-muted)]"
            )}
          >
            {eyebrow}
          </p>
        )}

        {heading && (
          <h1
            data-editor-field={isPreview ? "overlayHeading" : undefined}
            className={cn("pc-heading text-5xl sm:text-6xl md:text-8xl font-normal tracking-[-0.04em] leading-[0.94]", subheading ? "mb-5" : "mb-8")}
          >
            {heading}
          </h1>
        )}

        {subheading && (
          <p
            data-editor-field={isPreview ? "overlaySubheading" : undefined}
            className={cn(
              "max-w-xl mx-auto text-sm md:text-base leading-relaxed mb-8",
              hasImage ? "[text-shadow:0_1px_8px_rgba(0,0,0,0.45)]" : "text-[var(--pc-muted)]"
            )}
          >
            {subheading}
          </p>
        )}

        {ctaLabel && (
          <Link
            href={resolvedLink}
            style={ctaColour.style}
            className={cn(
              "inline-flex items-center justify-center gap-2.5 min-h-[46px] px-7 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] transition-transform duration-200 hover:-translate-y-0.5",
              hasImage
                ? "bg-[var(--pc-bg)] text-[var(--pc-text)] hover:opacity-90"
                : "bg-[var(--pc-accent)] text-[var(--pc-accent-text)] hover:opacity-85",
              ctaColour.className
            )}
          >
            <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
            <ArrowUpRight className="w-4 h-4 stroke-[1.75]" />
          </Link>
        )}
      </div>
    </section>
  );
}
