"use client";

import { PageHeading } from "@/components/themes/shared/PageHeading";
import { buttonColourProps, readButtonColour, MAIN_LOOK } from "@/lib/themes/buttonColours";
import React from "react";
import { cn } from "@/lib/utils";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import { resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import { resolveNewsletterColours, parseHex } from "@/lib/themes/newsletterContrast";
import { CORE_DEFAULT_TOKENS } from "@/components/themes/shared/tokens";
import {
  DEFAULT_NEWSLETTER_CONSENT,
  useNewsletterSignup,
} from "@/components/themes/shared/useNewsletterSignup";

export function NewsletterSection({
  settings = {},
  isPreview: previewOverride,
  className: stallClassName,
  buttonClassName: stallButtonClassName,
  sectionStyle: stallSectionStyle,
}: {
  settings?: Record<string, any>;
  isPreview?: boolean;
  /** Stall variant only: a theme's own panel class, added to the shared one. */
  className?: string;
  /** Stall variant only: a theme's own button class, used in place of the shared button. */
  buttonClassName?: string;
  /** Stall variant only: the section's own background from the stall's colour settings. */
  sectionStyle?: React.CSSProperties;
}) {
  const storefront = useStorefrontOptional();
  const isPreview = previewOverride ?? Boolean(storefront?.isPreview);
  const isShowcase = isPreview && Boolean(storefront?.store?.isShowcase);
  const form = resolveNewsletterFormConfig(settings, isPreview);
  const consentText =
    typeof settings.consentText === "string" && settings.consentText.trim()
      ? settings.consentText.trim()
      : DEFAULT_NEWSLETTER_CONSENT;

  const signup = useNewsletterSignup({
    storeId: storefront?.store?.id ?? null,
    subdomain: storefront?.subdomain ?? null,
    isPreview,
    action: form.action,
    fieldName: form.fieldName,
    consentText,
  });

  if (!form.visible) return null;

  const variant = settings.variant || "banner";
  const heading = settings.heading ?? "";
  const subheading = settings.subheading ?? "";
  const buttonLabel = settings.buttonLabel ?? "";
  const placeholder = settings.placeholder ?? "you@example.com";
  const customBg = settings.sectionStyle?.backgroundColor || settings.backgroundColor;
  const customFg = settings.sectionStyle?.textColor || settings.textColor;
  const hasCustomColours = Boolean(customBg || customFg);
  const bg = customBg || "var(--pc-surface)";
  // Measure with the store's resolved colours (owner's colours and dark mode included).
  // Only a colour that fails is replaced; the rest stay as the store set them.
  const tokens = storefront?.tokens ?? CORE_DEFAULT_TOKENS;
  const colours = resolveNewsletterColours({
    band: parseHex(customBg ?? "") ? customBg : tokens.surface,
    text: parseHex(customFg ?? "") ? customFg : tokens.text,
    accent: tokens.accent,
    accentText: tokens.accentText,
  });
  const fg = colours.text ?? (customFg || "var(--pc-text)");
  const buttonStyle = colours.button
    ? { backgroundColor: colours.button.background, color: colours.button.color }
    : undefined;
  const bc = buttonColourProps(settings, "buttonLabel", "main", MAIN_LOOK);
  const bcStyle = readButtonColour(settings, "buttonLabel").custom ? bc.style : { ...bc.style, ...buttonStyle };
  const quote = settings.quote ?? "";
  const quoteCaption = settings.quoteCaption ?? "";
  const statusText = signup.message || (isShowcase ? "This is a demo: sign-ups are not sent." : isPreview ? "Preview only: sign-ups are not saved." : "");

  // Stalls: one compact panel that follows the stall's own corners, type and button style.
  if (variant === "stall") {
    const ownButton = readButtonColour(settings, "buttonLabel").custom;
    return (
      <section
        className={cn("pc-stall-section pc-stall-newsletter", stallClassName)}
        style={
          customBg || customFg || stallSectionStyle
            ? { ...(customBg || customFg ? { backgroundColor: bg, color: fg } : null), ...stallSectionStyle }
            : undefined
        }
      >
        <div className="pc-stall-newsletter-copy">
          {heading && <h2 data-editor-field={isPreview ? "heading" : undefined}>{heading}</h2>}
          {subheading && <p data-editor-field={isPreview ? "subheading" : undefined}>{subheading}</p>}
        </div>
        <div className="pc-stall-newsletter-form">
          <form onSubmit={signup.handleSubmit} noValidate>
            <input {...signup.honeypotProps} />
            <input
              type="email"
              name={form.fieldName}
              required
              autoComplete="email"
              aria-label="Email address"
              value={signup.email}
              onChange={(e) => signup.setEmail(e.target.value)}
              placeholder={placeholder}
              className="pc-stall-newsletter-input"
            />
            {buttonLabel && (
              <button
                type="submit"
                disabled={signup.submitting}
                style={ownButton ? bc.style : undefined}
                className={cn(stallButtonClassName ?? "pc-stall-btn is-primary", ownButton && bc.className)}
              >
                <span data-editor-field={isPreview ? "buttonLabel" : undefined}>{buttonLabel}</span>
              </button>
            )}
          </form>
          <p data-editor-field={isPreview ? "consentText" : undefined} className="pc-stall-newsletter-note">
            {consentText}
          </p>
          {statusText ? <p role="status" className="pc-stall-newsletter-status">{statusText}</p> : null}
        </div>
      </section>
    );
  }

  if (variant === "split") {
    return (
      <section
        style={{ backgroundColor: bg, color: fg }}
        className={cn("pt-12 md:pt-14", storefront?.themeCode === "glowing" && "pb-12 md:pb-14")}
      >
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 grid grid-cols-1 md:grid-cols-[1.2fr_1fr] gap-8 md:gap-14 items-start">
          <div>
            {quote && <p data-editor-field={isPreview ? "quote" : undefined} className="pc-heading text-2xl md:text-3xl leading-snug">{quote}</p>}
            {quoteCaption && <p data-editor-field={isPreview ? "quoteCaption" : undefined} className="mt-2 text-xs font-semibold">{quoteCaption}</p>}
          </div>
          <div>
            {heading && <PageHeading data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-xl md:text-2xl mb-3">{heading}</PageHeading>}
            {subheading && <p data-editor-field={isPreview ? "subheading" : undefined} className="mb-3 text-sm opacity-80">{subheading}</p>}
            <form onSubmit={signup.handleSubmit} noValidate className="flex flex-col sm:flex-row gap-2.5">
              <input {...signup.honeypotProps} />
              <input
                type="email"
                name={form.fieldName}
                required
                value={signup.email}
                onChange={(e) => signup.setEmail(e.target.value)}
                placeholder={placeholder}
                className={cn(
                  "pc-input min-h-[44px] h-12 w-full sm:w-auto sm:flex-1 border px-4 text-sm rounded-[var(--pc-radius)] focus:outline-none",
                  hasCustomColours
                    ? "bg-transparent border-[color-mix(in_srgb,currentColor_28%,transparent)] text-current placeholder:text-[color-mix(in_srgb,currentColor_60%,transparent)] placeholder:opacity-100"
                    : "border-[var(--pc-text)] bg-[var(--pc-bg)] text-[var(--pc-text)]"
                )}
              />
              {buttonLabel && (
                <button
                  type="submit"
                  disabled={signup.submitting}
                  style={bcStyle}
                  className={cn("pc-btn min-h-[44px] h-12 px-8 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-sm font-semibold hover:opacity-85 transition-opacity disabled:opacity-60", bc.className)}
                >
                  <span data-editor-field={isPreview ? "buttonLabel" : undefined}>{buttonLabel}</span>
                </button>
              )}
            </form>
            <p data-editor-field={isPreview ? "consentText" : undefined} className="mt-2.5 text-xs opacity-75">
              {consentText}
            </p>
            {statusText ? <p role="status" className="mt-2 text-xs font-medium">{statusText}</p> : null}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className={cn(
        "py-20 md:py-28",
        variant === "card" && "mx-auto max-w-5xl my-12 rounded-[var(--pc-radius)] border border-[var(--pc-border)]"
      )}
      style={{ backgroundColor: bg, color: fg }}
    >
      <div className="max-w-2xl mx-auto px-6 text-center">
        {heading && (
          <PageHeading data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-3xl md:text-5xl font-black uppercase tracking-tighter mb-6">
            {heading}
          </PageHeading>
        )}
        {subheading && (
          <p data-editor-field={isPreview ? "subheading" : undefined} className="opacity-70 mb-10 text-[14px] uppercase font-bold tracking-widest">
            {subheading}
          </p>
        )}
        <form onSubmit={signup.handleSubmit} noValidate className="flex flex-col sm:flex-row gap-4">
          <input {...signup.honeypotProps} />
          <input
            type="email"
            name={form.fieldName}
            required
            value={signup.email}
            onChange={(e) => signup.setEmail(e.target.value)}
            placeholder={placeholder}
            className={cn(
              "min-h-[44px] h-14 w-full sm:w-auto sm:flex-1 bg-transparent border px-6 text-[12px] font-bold uppercase tracking-widest focus:outline-none focus:border-current transition-colors",
              hasCustomColours
                ? "border-[color-mix(in_srgb,currentColor_28%,transparent)] text-current placeholder:text-[color-mix(in_srgb,currentColor_60%,transparent)] placeholder:opacity-100"
                : "border-[color-mix(in_srgb,currentColor_20%,transparent)]"
            )}
          />
          {buttonLabel && (
            <button
              type="submit"
              disabled={signup.submitting}
              style={bcStyle}
              className={cn("min-h-[44px] h-14 px-10 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[12px] font-bold uppercase tracking-[0.2em] hover:opacity-85 transition-opacity disabled:opacity-60", bc.className)}
            >
              <span data-editor-field={isPreview ? "buttonLabel" : undefined}>{buttonLabel}</span>
            </button>
          )}
        </form>
        <p data-editor-field={isPreview ? "consentText" : undefined} className="mt-4 text-xs opacity-75">
          {consentText}
        </p>
        {statusText ? <p role="status" className="mt-3 text-xs font-medium">{statusText}</p> : null}
      </div>
    </section>
  );
}
