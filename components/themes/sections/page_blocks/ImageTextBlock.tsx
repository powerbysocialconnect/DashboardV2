"use client";

import { PageHeading } from "@/components/themes/shared/PageHeading";
import { buttonColourProps, readButtonColour, MAIN_LOOK } from "@/lib/themes/buttonColours";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useStorefrontOptional, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import type { PageSection } from "@/types/database";
import { RichText } from "./RichText";

export function ImageTextSection({ section }: { section: PageSection & Record<string, any> }) {
  const isPreview = Boolean(useStorefrontOptional()?.isPreview);
  const getStoreLink = useStoreLink();
  const isLeftImage = (section.image_position ?? section.imagePosition) !== "right";
  const imageUrl = section.image_url ?? section.image;
  const body = section.content ?? section.body ?? "";
  const ctaLabel = section.ctaLabel;
  const bc = buttonColourProps(section, "ctaLabel", "main", MAIN_LOOK);
  const ctaLink = section.ctaLink || "/collections/all";

  if (section.variant === "banner") {
    return (
      <section className="mx-auto max-w-[1440px] px-5 md:px-[54px] my-10 md:my-[52px]">
        <div
          className={cn(
            "grid md:grid-cols-[minmax(0,650px)_1fr] bg-[var(--pc-surface)]",
            !isLeftImage && "md:[direction:rtl]"
          )}
        >
          <div className="aspect-[650/274] md:aspect-auto md:min-h-[274px] overflow-hidden md:[direction:ltr]">
            {imageUrl && (
              <img src={imageUrl} alt={section.imageAlt || ""} className="h-full w-full object-cover" />
            )}
          </div>
          <div className="px-5 py-7 md:px-11 md:pt-9 md:pb-8 md:[direction:ltr]">
            {section.heading && (
              <PageHeading data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-3xl md:text-[41px] leading-tight mb-4 text-[var(--pc-text)]">
                {section.heading}
              </PageHeading>
            )}
            {body && <p data-editor-field={isPreview ? "body" : undefined} className="text-[17px] mb-7 text-[var(--pc-text)]">{String(body)}</p>}
            {ctaLabel && (
              <Link
                href={String(ctaLink).startsWith("http") ? ctaLink : getStoreLink(ctaLink)}
                data-pc-button
                className={cn("inline-flex items-center justify-center min-h-[48px] px-8 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[999px] text-[12px] font-bold uppercase tracking-[0.16em] hover:opacity-85 transition-opacity", bc.className)}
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

  return (
    <section className="mx-auto max-w-[1400px] px-6 py-16 md:py-24">
      <div
        className={cn(
          "grid items-center gap-12 md:grid-cols-2 lg:gap-20",
          !isLeftImage && "md:[direction:rtl]"
        )}
      >
        <div className="aspect-[4/5] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] md:[direction:ltr]">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={section.image_alt || ""}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)] text-[var(--pc-muted)]">
              <span className="text-sm uppercase tracking-widest">Image</span>
            </div>
          )}
        </div>

        <div className="md:[direction:ltr]">
          {section.heading && (
            <PageHeading data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-2xl font-black uppercase tracking-tight md:text-3xl text-[var(--pc-text)]">
              {section.heading}
            </PageHeading>
          )}
          {(body || section.content_doc) && (
            <div className="mt-6">
              <RichText doc={section.content_doc} fallbackText={String(body)} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
