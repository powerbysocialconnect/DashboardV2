"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function BrandStatementSection({ settings = {} }: { settings?: Record<string, any> }) {
  const variant = settings.variant || "centered";
  const heading = settings.heading;
  const body = settings.body;

  if (!heading && !body) return null;

  return (
    <section className="bg-[var(--pc-bg)] py-20 md:py-28 border-b border-[var(--pc-border)]">
      <div
        className={cn(
          "max-w-4xl mx-auto px-6",
          variant === "editorial" ? "text-left" : "text-center"
        )}
      >
        {heading && (
          <h2
            data-editor-field="heading"
            className="pc-heading text-2xl md:text-4xl font-black uppercase tracking-tighter leading-tight mb-6 text-[var(--pc-text)]"
          >
            {heading}
          </h2>
        )}
        {body && (
          <p
            data-editor-field="body"
            className="text-[16px] md:text-[18px] text-[var(--pc-muted)] leading-relaxed font-normal"
          >
            {body}
          </p>
        )}
      </div>
    </section>
  );
}
