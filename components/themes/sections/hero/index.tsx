"use client";

import { PageHeading } from "@/components/themes/shared/PageHeading";
import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { isCommerceHref, isSiteModeStore } from "@/lib/themes/siteMode";
import { useStorefrontOptional, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { MAIN_LOOK, buttonColourProps } from "@/lib/themes/buttonColours";

const FOCUS_POSITIONS: Record<string, string> = {
  left: "22% center",
  center: "50% center",
  right: "78% center",
};

export interface HeroSectionProps {
  settings?: Record<string, any>;
  subdomain?: string;
}

export function HeroSection({ settings = {} }: HeroSectionProps) {
  const ctx = useStorefrontOptional();
  const isPreview = Boolean(ctx?.isPreview);
  const getStoreLink = useStoreLink();
  const isSiteMode = ctx?.isSiteMode ?? isSiteModeStore(ctx?.store);
  const variant = settings.variant || "centered";
  const eyebrow = settings.eyebrow;
  const heading = settings.overlayHeading ?? settings.heading;
  const subheading = settings.overlaySubheading ?? settings.subheading;
  const ctaLabel = settings.ctaLabel ?? settings.button_text;
  const ctaLink = settings.ctaLink ?? settings.button_url;
  // This button's own colour choice (default: the theme's colours).
  const bc = buttonColourProps(settings, "ctaLabel", "main", MAIN_LOOK);
  const desktopImage = settings.desktopImage ?? settings.background_image_url;
  const mobileImage = settings.mobileImage || desktopImage;
  const position = settings.overlayPosition || (variant === "left" ? "left" : "center");
  const panelColor = settings.panelColor || "";
  const imageSide = settings.imageSide === "left" ? "left" : "right";
  const splitRatio = settings.splitRatio === "40/60" ? "40/60" : "50/50";
  const cardPosition = settings.cardPosition === "right" ? "right" : "left";
  const cardColor = settings.cardColor || "";
  const insetImage = settings.insetImage || "";
  // Optional "Focus point": which part of the picture stays in view when a phone crops the sides.
  const focusStyle = FOCUS_POSITIONS[String(settings.focusPoint)]
    ? { objectPosition: FOCUS_POSITIONS[String(settings.focusPoint)] }
    : undefined;
  const imageShape = settings.imageShape === "portrait" ? "portrait" : "landscape";

  const rawLink = ctaLink || "/collections/all";
  const showCta = Boolean(ctaLabel) && !(isSiteMode && isCommerceHref(rawLink));
  const resolvedLink = ctaLink
    ? ctaLink.startsWith("http")
      ? ctaLink
      : getStoreLink(ctaLink)
    : getStoreLink("/collections/all");

  const renderHeroImage = () =>
    desktopImage ? (
      <>
        <img
          src={desktopImage}
          alt={heading || ""}
          className={cn(
            "w-full h-full object-cover hidden md:block",
            !mobileImage && "block"
          )}
          style={focusStyle}
        />
        {mobileImage && (
          <img
            src={mobileImage}
            alt={heading || ""}
            className="w-full h-full object-cover md:hidden"
            style={focusStyle}
          />
        )}
      </>
    ) : (
      <div className="w-full h-full bg-[color-mix(in_srgb,var(--pc-text)_6%,transparent)]" />
    );

  if (variant === "framed-split") {
    const gridCols =
      splitRatio === "40/60"
        ? imageSide === "left"
          ? "md:grid-cols-[3fr_2fr]"
          : "md:grid-cols-[2fr_3fr]"
        : "md:grid-cols-2";

    const imageBlock = (
      <div className={cn("p-6 md:p-10 lg:p-12", imageSide === "left" && "md:order-1")}>
        <div className="relative">
          <div
            className={cn(
              "relative aspect-[4/3] w-full overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)]",
              imageShape === "portrait" ? "md:aspect-[4/5]" : "md:aspect-[6/5]"
            )}
          >
            {renderHeroImage()}
          </div>
          {insetImage && (
            <img
              src={insetImage}
              alt=""
              data-pc-hero-inset
              className="absolute bottom-6 -right-4 md:-right-8 w-[26%] aspect-[5/6] object-cover rounded-[var(--pc-radius)] shadow-sm"
            />
          )}
        </div>
      </div>
    );

    const textBlock = (
      <div
        className={cn(
          "min-w-0 px-6 py-12 md:px-12 lg:px-16 md:py-20",
          imageSide === "left" && "md:order-2"
        )}
      >
        {eyebrow && (
          <p data-editor-field={isPreview ? "eyebrow" : undefined} className="text-[11px] font-bold uppercase tracking-[0.22em] opacity-85 mb-4">
            {eyebrow}
          </p>
        )}
        {heading && (
          <PageHeading as="h1" data-editor-field={isPreview ? "overlayHeading" : undefined} className="pc-heading pc-hero-title text-4xl md:text-6xl font-black uppercase tracking-tighter leading-[0.95] mb-6">
            {heading}
          </PageHeading>
        )}
        {subheading && (
          <p data-editor-field={isPreview ? "overlaySubheading" : undefined} className="text-base md:text-lg opacity-85 leading-relaxed mb-8 max-w-lg">
            {subheading}
          </p>
        )}
        {showCta && (
          <Link
            href={resolvedLink}
            className={cn("inline-flex min-h-[44px] items-center px-8 py-4 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-85", bc.className)}
            style={bc.style}
          >
            <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
          </Link>
        )}
      </div>
    );

    return (
      <section
        className="w-full border-b border-[var(--pc-border)]"
        style={{
          backgroundColor: panelColor || "var(--pc-surface)",
          color: panelColor ? "var(--pc-bg)" : "var(--pc-text)",
        }}
      >
        <div className={cn("max-w-[1600px] mx-auto grid grid-cols-1 items-center", gridCols)}>
          {textBlock}
          {imageBlock}
        </div>
      </section>
    );
  }

  if (variant === "flanked") {
    return (
      <section
        className="w-full border-b border-[var(--pc-border)]"
        style={{ backgroundColor: panelColor || "var(--pc-bg)" }}
      >
        <div className="max-w-[1600px] mx-auto grid grid-cols-1 md:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,3fr)] gap-6 md:gap-10 items-center px-4 md:px-12 py-6 md:py-10">
          <div className="relative aspect-[4/5] md:aspect-[3/4] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] md:order-1 order-2">
            {renderHeroImage()}
          </div>
          <div className="text-center md:order-2 order-1 py-6 md:py-0">
            {eyebrow && (
              <p data-editor-field={isPreview ? "eyebrow" : undefined} className="text-[13px] mb-6 text-[var(--pc-text)] opacity-85">{eyebrow}</p>
            )}
            {heading && (
              <PageHeading as="h1" data-editor-field={isPreview ? "overlayHeading" : undefined} className="pc-heading pc-hero-title text-4xl md:text-6xl leading-[1.02] mb-6 text-[var(--pc-text)]">
                {heading}
              </PageHeading>
            )}
            {subheading && (
              <p data-editor-field={isPreview ? "overlaySubheading" : undefined} className="text-base md:text-[15px] text-[var(--pc-text)] mb-8">{subheading}</p>
            )}
            {showCta && (
              <Link
                href={resolvedLink}
                className={cn("inline-block px-8 py-3.5 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-sm font-semibold transition-opacity hover:opacity-85", bc.className)}
                style={bc.style}
              >
                <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
              </Link>
            )}
          </div>
          {insetImage && (
            <div className="relative aspect-[4/5] md:aspect-[3/4] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] md:order-3 order-3">
              <img src={insetImage} alt="" data-pc-hero-inset className="w-full h-full object-cover" />
            </div>
          )}
        </div>
      </section>
    );
  }

  if (variant === "split") {
    const gridCols =
      splitRatio === "40/60"
        ? imageSide === "left"
          ? "md:grid-cols-[3fr_2fr]"
          : "md:grid-cols-[2fr_3fr]"
        : "md:grid-cols-2";

    return (
      <section className="w-full bg-[var(--pc-bg)] border-b border-[var(--pc-border)]">
        <div className={cn("max-w-[1600px] mx-auto grid grid-cols-1 items-stretch", gridCols)}>
          <div
            className={cn(
              "min-w-0 px-6 py-16 md:px-12 lg:px-16 md:py-24 flex flex-col justify-center",
              imageSide === "left" && "md:order-2"
            )}
            style={panelColor ? { backgroundColor: panelColor } : undefined}
          >
            {eyebrow && (
              <p data-editor-field={isPreview ? "eyebrow" : undefined} className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--pc-muted)] mb-4">
                {eyebrow}
              </p>
            )}
            {heading && (
              <PageHeading as="h1" data-editor-field={isPreview ? "overlayHeading" : undefined} className="pc-heading pc-hero-title text-4xl md:text-6xl font-black uppercase tracking-tighter text-[var(--pc-text)] leading-[0.95] mb-6">
                {heading}
              </PageHeading>
            )}
            {subheading && (
              <p data-editor-field={isPreview ? "overlaySubheading" : undefined} className="text-base md:text-lg text-[var(--pc-muted)] leading-relaxed mb-8 max-w-lg">
                {subheading}
              </p>
            )}
            {showCta && (
              <div>
                <Link
                  href={resolvedLink}
                  className={cn("inline-flex min-h-[44px] items-center px-8 py-4 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-85", bc.className)}
                  style={bc.style}
                >
                  <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
                </Link>
              </div>
            )}
          </div>
          <div
            className={cn(
              "relative aspect-[4/3] md:aspect-auto md:h-[70vh] min-h-[360px] bg-[var(--pc-surface)] overflow-hidden",
              imageSide === "left" && "md:order-1"
            )}
          >
            {renderHeroImage()}
          </div>
        </div>
      </section>
    );
  }

  if (variant === "overlay-card") {
    return (
      <section className="relative w-full min-h-[540px] md:h-[78vh] overflow-hidden bg-[var(--pc-surface)] flex items-end">
        <div className="absolute inset-0 z-0">{renderHeroImage()}</div>
        <div
          className={cn(
            "relative z-10 w-full max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 pb-8 md:pb-12 flex",
            cardPosition === "right" ? "justify-end" : "justify-start"
          )}
        >
          <div
            className="w-full max-w-lg p-7 md:p-10 rounded-[var(--pc-radius)] border border-[var(--pc-border)] shadow-sm"
            style={{ backgroundColor: cardColor || "var(--pc-bg)" }}
          >
            {eyebrow && (
              <p data-editor-field={isPreview ? "eyebrow" : undefined} className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--pc-muted)] mb-3">
                {eyebrow}
              </p>
            )}
            {heading && (
              <PageHeading as="h1" data-editor-field={isPreview ? "overlayHeading" : undefined} className="pc-heading pc-hero-title text-3xl md:text-5xl font-black uppercase tracking-tighter text-[var(--pc-text)] leading-[0.95] mb-4">
                {heading}
              </PageHeading>
            )}
            {subheading && (
              <p data-editor-field={isPreview ? "overlaySubheading" : undefined} className="text-sm md:text-base text-[var(--pc-muted)] leading-relaxed mb-6">
                {subheading}
              </p>
            )}
            {showCta && (
              <Link
                href={resolvedLink}
                className={cn("inline-flex min-h-[44px] items-center px-8 py-3.5 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-85", bc.className)}
                style={bc.style}
              >
                <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
              </Link>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (variant === "blob") {
    return (
      <section className="relative w-full min-h-[560px] md:min-h-[498px] overflow-hidden bg-[var(--pc-surface)] flex items-end md:items-start">
        <div className="absolute inset-0 z-0">{renderHeroImage()}</div>
        <div
          className="relative z-10 m-3 md:mt-[119px] md:ml-[54px] md:mb-0 w-[calc(100%-1.5rem)] md:w-[403px] px-6 py-8 md:px-5 md:pt-11 md:pb-9 text-center text-[var(--pc-text)] rounded-[36px] md:rounded-[115px_125px_110px_105px/135px_140px_150px_140px]"
          style={{ backgroundColor: panelColor || "var(--pc-bg)" }}
        >
          {eyebrow && <p data-editor-field={isPreview ? "eyebrow" : undefined} className="text-base md:text-[17px] mb-3">{eyebrow}</p>}
          {heading && (
            <PageHeading as="h1" data-editor-field={isPreview ? "overlayHeading" : undefined} className="pc-heading text-5xl md:text-[57px] leading-none mb-4">{heading}</PageHeading>
          )}
          {subheading && <p data-editor-field={isPreview ? "overlaySubheading" : undefined} className="text-[15px] mb-5">{subheading}</p>}
          {showCta && (
            <Link
              href={resolvedLink}
              data-pc-button
              className={cn("inline-flex items-center justify-center min-h-[44px] px-8 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[999px] text-[12px] font-bold uppercase tracking-[0.16em] transition-opacity hover:opacity-85", bc.className)}
              style={bc.style}
            >
              <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
            </Link>
          )}
        </div>
      </section>
    );
  }

  if (variant === "minimal") {
    return (
      <section className="w-full bg-[var(--pc-bg)] py-20 md:py-28 border-b border-[var(--pc-border)]">
        <div className="max-w-4xl mx-auto px-6 text-center">
          {eyebrow && (
            <p data-editor-field={isPreview ? "eyebrow" : undefined} className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--pc-muted)] mb-4">
              {eyebrow}
            </p>
          )}
          {heading && (
            <PageHeading as="h1" data-editor-field={isPreview ? "overlayHeading" : undefined} className="pc-heading pc-hero-title text-4xl md:text-7xl font-black uppercase tracking-tighter text-[var(--pc-text)] leading-[0.9] mb-6">
              {heading}
            </PageHeading>
          )}
          {subheading && (
            <p data-editor-field={isPreview ? "overlaySubheading" : undefined} className="text-base md:text-lg text-[var(--pc-muted)] max-w-2xl mx-auto mb-8">
              {subheading}
            </p>
          )}
          {showCta && (
            <Link
              href={resolvedLink}
              className={cn("inline-flex min-h-[44px] items-center px-8 py-3.5 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-85", bc.className)}
              style={bc.style}
            >
              <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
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
              style={focusStyle}
            />
            {mobileImage && (
              <img src={mobileImage} alt="" className="w-full h-full object-cover md:hidden" style={focusStyle} />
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
          {eyebrow && (
            <p
              data-editor-field={isPreview ? "eyebrow" : undefined}
              className={cn(
                "text-[11px] font-bold uppercase tracking-[0.22em] mb-4",
                desktopImage ? "text-[var(--pc-bg)] opacity-85" : "text-[var(--pc-muted)]"
              )}
            >
              {eyebrow}
            </p>
          )}
          {heading && (
            <PageHeading as="h1"
              data-editor-field={isPreview ? "overlayHeading" : undefined}
              className={cn(
                "pc-heading text-5xl md:text-8xl font-black uppercase tracking-tighter leading-[0.85] mb-8",
                desktopImage ? "text-[var(--pc-bg)]" : "text-[var(--pc-text)]"
              )}
            >
              {heading}
            </PageHeading>
          )}
          {subheading && (
            <p
              data-editor-field={isPreview ? "overlaySubheading" : undefined}
              className={cn(
                "text-base md:text-lg mb-8 max-w-xl",
                position === "center" && "mx-auto",
                desktopImage ? "text-[var(--pc-bg)] opacity-90" : "text-[var(--pc-muted)]"
              )}
            >
              {subheading}
            </p>
          )}
          {showCta && (
            <Link
              href={resolvedLink}
              className={cn("inline-flex min-h-[44px] items-center px-8 py-4 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-85", bc.className)}
              style={bc.style}
            >
              <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
