"use client";

import { PageHeading } from "@/components/themes/shared/PageHeading";
import React from "react";
import { cn } from "@/lib/utils";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";

export function BrandStatementSection({ settings = {} }: { settings?: Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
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
          <PageHeading
            data-editor-field={isPreview ? "heading" : undefined}
            className="pc-heading text-2xl md:text-4xl font-black uppercase tracking-tighter leading-tight mb-6 text-[var(--pc-text)]"
          >
            {heading}
          </PageHeading>
        )}
        {body && (
          <p
            data-editor-field={isPreview ? "body" : undefined}
            className="text-[16px] md:text-[18px] text-[var(--pc-muted)] leading-relaxed font-normal"
          >
            {body}
          </p>
        )}
      </div>
    </section>
  );
}
