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
            className="flex-1 h-14 bg-transparent border border-[color-mix(in_srgb,currentColor_20%,transparent)] px-6 text-[12px] font-bold uppercase tracking-widest focus:outline-none focus:border-current transition-colors"
          />
          {buttonLabel && (
            <button
              type="submit"
              className="h-14 px-10 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[12px] font-bold uppercase tracking-[0.2em] hover:opacity-85 transition-opacity"
            >
              {submitted ? "✓" : buttonLabel}
            </button>
          )}
        </form>
      </div>
    </section>
  );
}
