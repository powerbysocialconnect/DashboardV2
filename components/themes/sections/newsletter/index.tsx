"use client";

import { PageHeading } from "@/components/themes/shared/PageHeading";
import { buttonColourProps, readButtonColour, MAIN_LOOK } from "@/lib/themes/buttonColours";
import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import { NEWSLETTER_CLOSED_TEXT, resolveNewsletterFormConfig } from "@/lib/themes/newsletterTarget";
import { resolveNewsletterColours, parseHex } from "@/lib/themes/newsletterContrast";
import { CORE_DEFAULT_TOKENS } from "@/components/themes/shared/tokens";

export function NewsletterSection({
  settings = {},
  isPreview: previewOverride,
}: {
  settings?: Record<string, any>;
  isPreview?: boolean;
}) {
  const storefront = useStorefrontOptional();
  const isPreview = previewOverride ?? Boolean(storefront?.isPreview);
  const isShowcase = isPreview && Boolean(storefront?.store?.isShowcase);
  const form = resolveNewsletterFormConfig(settings, isPreview);
  const [closedStatus, setClosedStatus] = useState("");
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
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (isPreview) event.preventDefault();
    // The public demo sends nothing either, and says so only when a visitor tries.
    if (isShowcase) setClosedStatus("This is a demo: sign-ups are not sent.");
    if (form.closed) {
      // No sign-up address yet: say so honestly instead of pretending to sign up.
      event.preventDefault();
      setClosedStatus(NEWSLETTER_CLOSED_TEXT);
    }
  };
  const closedNote = form.closed || isShowcase ? closedStatus : "";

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
            <form
              method="post"
              action={form.action}
              target={form.action ? "_blank" : undefined}
              rel={form.action ? "noopener" : undefined}
              onSubmit={handleSubmit}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="email"
                name={form.fieldName}
                required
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
                  style={bcStyle}
                  className={cn("pc-btn min-h-[44px] h-12 px-8 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-sm font-semibold hover:opacity-85 transition-opacity", bc.className)}
                >
                  <span data-editor-field={isPreview ? "buttonLabel" : undefined}>{buttonLabel}</span>
                </button>
              )}
            </form>
            {isPreview && !isShowcase && <p role="status" className="mt-3 text-xs font-medium">Preview only: sign-ups are not sent.</p>}
            {(form.closed || isShowcase) && <p role="status" className="mt-3 text-xs font-medium">{closedNote}</p>}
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
        <form
          method="post"
          action={form.action}
          target={form.action ? "_blank" : undefined}
          rel={form.action ? "noopener" : undefined}
          onSubmit={handleSubmit}
          className="flex flex-col sm:flex-row gap-4"
        >
          <input
            type="email"
            name={form.fieldName}
            required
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
              style={bcStyle}
              className={cn("min-h-[44px] h-14 px-10 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[12px] font-bold uppercase tracking-[0.2em] hover:opacity-85 transition-opacity", bc.className)}
            >
              <span data-editor-field={isPreview ? "buttonLabel" : undefined}>{buttonLabel}</span>
            </button>
          )}
        </form>
        {isPreview && !isShowcase && <p role="status" className="mt-6 text-xs font-medium">Preview only: sign-ups are not sent.</p>}
        {(form.closed || isShowcase) && <p role="status" className="mt-6 text-xs font-medium">{closedNote}</p>}
      </div>
    </section>
  );
}
