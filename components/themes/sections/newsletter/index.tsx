"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";

export function NewsletterSection({ settings = {} }: { settings?: Record<string, any> }) {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const variant = settings.variant || "banner";
  const heading = settings.heading ?? "";
  const subheading = settings.subheading ?? "";
  const buttonLabel = settings.buttonLabel ?? "";
  const placeholder = settings.placeholder ?? "you@example.com";
  const bg = settings.backgroundColor || "var(--pc-surface)";
  const fg = settings.textColor || "var(--pc-text)";
  const quote = settings.quote ?? "";
  const quoteCaption = settings.quoteCaption ?? "";

  if (variant === "split") {
    return (
      <section style={{ backgroundColor: bg, color: fg }} className="pt-12 md:pt-14">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 grid grid-cols-1 md:grid-cols-[1.2fr_1fr] gap-8 md:gap-14 items-start">
          <div>
            {quote && <p className="pc-heading text-2xl md:text-3xl leading-snug">{quote}</p>}
            {quoteCaption && <p className="mt-2 text-xs font-semibold">{quoteCaption}</p>}
          </div>
          <div>
            {heading && <h2 className="pc-heading text-xl md:text-2xl mb-3">{heading}</h2>}
            {subheading && <p className="mb-3 text-sm opacity-80">{subheading}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (email.trim()) setSubmitted(true);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={placeholder}
                className="pc-input min-h-[44px] h-12 w-full sm:w-auto sm:flex-1 border border-[var(--pc-text)] bg-[var(--pc-bg)] px-4 text-sm text-[var(--pc-text)] rounded-[var(--pc-radius)] focus:outline-none"
              />
              {buttonLabel && (
                <button
                  type="submit"
                  className="pc-btn min-h-[44px] h-12 px-8 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-sm font-semibold hover:opacity-85 transition-opacity"
                >
                  {submitted ? "✓" : buttonLabel}
                </button>
              )}
            </form>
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
          <h2 className="pc-heading text-3xl md:text-5xl font-black uppercase tracking-tighter mb-6">
            {heading}
          </h2>
        )}
        {subheading && (
          <p className="opacity-70 mb-10 text-[14px] uppercase font-bold tracking-widest">
            {subheading}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim()) setSubmitted(true);
          }}
          className="flex flex-col sm:flex-row gap-4"
        >
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={placeholder}
            className="min-h-[44px] h-14 w-full sm:w-auto sm:flex-1 bg-transparent border border-[color-mix(in_srgb,currentColor_20%,transparent)] px-6 text-[12px] font-bold uppercase tracking-widest focus:outline-none focus:border-current transition-colors"
          />
          {buttonLabel && (
            <button
              type="submit"
              className="min-h-[44px] h-14 px-10 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[12px] font-bold uppercase tracking-[0.2em] hover:opacity-85 transition-opacity"
            >
              {submitted ? "✓" : buttonLabel}
            </button>
          )}
        </form>
      </div>
    </section>
  );
}
