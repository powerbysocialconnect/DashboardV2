"use client";

import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import type { PageSection } from "@/types/database";
import { RichText } from "./RichText";

export function TextSection({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const body = section.content ?? section.body ?? "";
  const heading = section.heading;
  return (
    <section className="mx-auto max-w-3xl px-6 py-16 md:py-24">
      {heading && (
        <h2 data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-2xl font-black uppercase tracking-tight md:text-3xl text-[var(--pc-text)] mb-6">
          {heading}
        </h2>
      )}
      <RichText doc={section.content_doc} fallbackText={String(body)} />
    </section>
  );
}
