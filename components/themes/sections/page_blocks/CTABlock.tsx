"use client";

import { PageHeading } from "@/components/themes/shared/PageHeading";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useStorefrontOptional, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { buttonStyleClasses } from "@/lib/pages/parts/buttonStyle";
import type { PageSection } from "@/types/database";

export function CTABannerSection({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const getStoreLink = useStoreLink();
  const bgColor = section.sectionStyle?.backgroundColor || section.cta_background_color || "var(--pc-accent)";
  const fgColor =
    section.sectionStyle?.textColor ||
    (section.cta_background_color ? "var(--pc-bg)" : "var(--pc-accent-text)");
  const href = section.cta_button_url
    ? section.cta_button_url.startsWith("http")
      ? section.cta_button_url
      : getStoreLink(section.cta_button_url)
    : undefined;

  return (
    <section
      className="px-6 py-20 md:py-28 text-center"
      style={{ backgroundColor: bgColor, color: fgColor }}
    >
      <div className="mx-auto max-w-2xl">
        {section.cta_heading && (
          <PageHeading data-editor-field={isPreview ? "cta_heading" : undefined} className="pc-heading text-2xl font-black uppercase tracking-tight md:text-4xl">
            {section.cta_heading}
          </PageHeading>
        )}
        {section.cta_description && (
          <p data-editor-field={isPreview ? "cta_description" : undefined} className="mt-4 text-[14px] leading-relaxed opacity-80">
            {section.cta_description}
          </p>
        )}
        {section.cta_button_text && href && (
          <Link href={href} className={`mt-8 ${buttonStyleClasses(section)}`}>
            <span data-editor-field={isPreview ? "cta_button_text" : undefined}>{section.cta_button_text}</span>
            {section.cta_button_arrow === true && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </Link>
        )}
      </div>
    </section>
  );
}
