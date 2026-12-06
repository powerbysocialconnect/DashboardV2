"use client";

import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { isCommerceHref, isSiteModeStore } from "@/lib/themes/siteMode";
import { useStorefrontOptional, useStoreLink } from "@/components/themes/shared/ThemeFrame";

export interface HeroSectionProps {
  settings?: Record<string, any>;
  subdomain?: string;
}

export function HeroSection({ settings = {} }: HeroSectionProps) {
  const ctx = useStorefrontOptional();
  const getStoreLink = useStoreLink();
  const isSiteMode = ctx?.isSiteMode ?? isSiteModeStore(ctx?.store);
  const variant = settings.variant || "centered";
  const heading = settings.overlayHeading ?? settings.heading;
  const subheading = settings.overlaySubheading ?? settings.subheading;
  const ctaLabel = settings.ctaLabel ?? settings.button_text;
  const ctaLink = settings.ctaLink ?? settings.button_url;
  const desktopImage = settings.desktopImage ?? settings.background_image_url;
  const mobileImage = settings.mobileImage || desktopImage;
  const position = settings.overlayPosition || (variant === "left" ? "left" : "center");

  const rawLink = ctaLink || "/collections/all";
  const showCta = Boolean(ctaLabel) && !(isSiteMode && isCommerceHref(rawLink));
  const resolvedLink = ctaLink
    ? ctaLink.startsWith("http")
      ? ctaLink
      : getStoreLink(ctaLink)
    : getStoreLink("/collections/all");

  if (variant === "split") {
    return (
      <section className="w-full bg-[var(--pc-bg)] border-b border-[var(--pc-border)]">
        <div className="max-w-[1600px] mx-auto grid grid-cols-1 md:grid-cols-2 items-center">
          <div className="min-w-0 px-6 py-16 md:px-12 lg:px-16 md:py-24">
            {heading && (
              <h1 className="pc-heading text-4xl md:text-6xl font-black uppercase tracking-tighter text-[var(--pc-text)] leading-[0.95] mb-6">
                {heading}
              </h1>
            )}
            {subheading && (
              <p className="text-base md:text-lg text-[var(--pc-muted)] leading-relaxed mb-8 max-w-lg">
                {subheading}
              </p>
            )}
            {showCta && (
              <Link
                href={resolvedLink}
                className="inline-block px-8 py-4 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-85"
              >
                {ctaLabel}
              </Link>
            )}
          </div>
          <div className="relative aspect-[4/3] md:aspect-auto md:h-[70vh] min-h-[360px] bg-[var(--pc-surface)] overflow-hidden">
            {desktopImage ? (
              <>
                <img
                  src={desktopImage}
                  alt={heading || ""}
                  className={cn(
                    "w-full h-full object-cover hidden md:block",
                    !mobileImage && "block"
                  )}
                />
                {mobileImage && (
                  <img
                    src={mobileImage}
                    alt={heading || ""}
                    className="w-full h-full object-cover md:hidden"
                  />
                )}
              </>
            ) : (
              <div className="w-full h-full bg-[color-mix(in_srgb,var(--pc-text)_6%,transparent)]" />
            )}
          </div>
        </div>
      </section>
    );
  }

  if (variant === "minimal") {
    return (
      <section className="w-full bg-[var(--pc-bg)] py-20 md:py-28 border-b border-[var(--pc-border)]">
        <div className="max-w-4xl mx-auto px-6 text-center">
          {heading && (
            <h1 className="pc-heading text-4xl md:text-7xl font-black uppercase tracking-tighter text-[var(--pc-text)] leading-[0.9] mb-6">
              {heading}
            </h1>
          )}
          {subheading && (
            <p className="text-base md:text-lg text-[var(--pc-muted)] max-w-2xl mx-auto mb-8">
              {subheading}
            </p>
          )}
          {showCta && (
            <Link
              href={resolvedLink}
              className="inline-block px-8 py-3.5 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-85"
            >
              {ctaLabel}
            </Link>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="relative w-full h-[80vh] min-h-[540px] overflow-hidden bg-[var(--pc-surface)] flex items-center">
      <div className="absolute inset-0 z-0">
        {desktopImage ? (
          <>
            <img
              src={desktopImage}
              alt=""
              className={cn(
                "w-full h-full object-cover hidden md:block transition-transform duration-[10s] hover:scale-105",
                !mobileImage && "block"
              )}
            />
            {mobileImage && (
              <img src={mobileImage} alt="" className="w-full h-full object-cover md:hidden" />
            )}
            <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--pc-text)_35%,transparent)]" />
          </>
        ) : (
          <div className="w-full h-full bg-[color-mix(in_srgb,var(--pc-text)_8%,var(--pc-surface))]" />
        )}
      </div>

      <div
        className={cn(
          "relative z-10 w-full max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 flex",
          position === "left"
            ? "justify-start text-left"
            : position === "right"
            ? "justify-end text-right"
            : "justify-center text-center"
        )}
      >
        <div className="max-w-3xl">
          {heading && (
            <h1
              className={cn(
                "pc-heading text-5xl md:text-8xl font-black uppercase tracking-tighter leading-[0.85] mb-8",
                desktopImage ? "text-[var(--pc-bg)]" : "text-[var(--pc-text)]"
              )}
            >
              {heading}
            </h1>
          )}
          {subheading && (
            <p
              className={cn(
                "text-lg md:text-xl font-medium tracking-tight mb-10 max-w-xl",
                position === "center" && "mx-auto",
                desktopImage
                  ? "text-[color-mix(in_srgb,var(--pc-bg)_90%,transparent)]"
                  : "text-[var(--pc-muted)]"
              )}
            >
              {subheading}
            </p>
          )}
          {showCta && (
            <Link
              href={resolvedLink}
              className="inline-block px-10 py-4 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[12px] font-bold uppercase tracking-[0.2em] transition-transform active:scale-95 hover:opacity-85"
            >
              {ctaLabel}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
