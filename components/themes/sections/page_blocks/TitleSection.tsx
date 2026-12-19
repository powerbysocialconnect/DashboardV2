"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { readTitle, titleSizeClass } from "@/lib/pages/titlePart";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import type { PageSection } from "@/types/database";
import { usePageHeadingLevel } from "@/components/themes/shared/PageHeading";

/** Big title block. All text is plain React text, so no HTML or CSS can come from the owner. */
export function TitleSection({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const t = readTitle(section);
  const Heading = usePageHeadingLevel(t.level);
  if (!t.text && !t.label && !t.subtitle) return null;
  const center = t.align === "center";

  return (
    <section className={cn("mx-auto max-w-[1400px] px-6 pt-14 md:px-[54px] md:pt-20", center && "text-center")}>
      <div className={cn("max-w-4xl", center && "mx-auto")}>
        {t.label && (
          <p
            data-editor-field={isPreview ? "title_label" : undefined}
            className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--pc-muted)]"
          >
            {t.label}
          </p>
        )}
        {t.text && (
          <Heading
            data-editor-field={isPreview ? "title_text" : undefined}
            className={cn("pc-heading font-black uppercase tracking-tight text-[var(--pc-text)]", titleSizeClass(t.size))}
          >
            {t.text}
          </Heading>
        )}
        {t.subtitle && (
          <p
            data-editor-field={isPreview ? "title_subtitle" : undefined}
            className="mt-5 text-[16px] leading-[1.7] text-[var(--pc-muted)] md:text-[18px]"
          >
            {t.subtitle}
          </p>
        )}
      </div>
    </section>
  );
}
