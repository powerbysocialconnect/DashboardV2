"use client";

/** A written page's picture-and-text part (About), drawn like the Home photo and story. */
import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { PageHeading } from "@/components/themes/shared/PageHeading";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { str } from "@/components/themes/shop-kit/shared";
import { RichText } from "@/components/themes/sections/page_blocks/RichText";
import { buttonColourProps, MAIN_LOOK } from "@/lib/themes/buttonColours";
import { usePageHref } from "./links";

export default function StoryPage({ section }: PageViewData["story"]) {
  const { isPreview } = useStorefront();
  const pageHref = usePageHref();
  const image = str(section.image_url) || str(section.image);
  const body = str(section.content) || str(section.body);
  const label = str(section.ctaLabel);
  const href = label ? pageHref(str(section.ctaLink) || "/collections/all") : "";
  const right = (section.image_position ?? section.imagePosition) === "right";
  const button = buttonColourProps(section, "ctaLabel", "main", MAIN_LOOK);
  const field = (name: string) => (isPreview ? name : undefined);

  return (
    <section className={`lc-story lc-story-page lc-wrap${right ? " lc-story-right" : ""}`}>
      {image ? <img src={image} alt={str(section.image_alt) || str(section.imageAlt)} /> : null}
      <div className="lc-story-copy">
        {str(section.heading) ? (
          <PageHeading className="lc-h2" data-editor-field={field("heading")}>
            {str(section.heading)}
          </PageHeading>
        ) : null}
        {body || section.content_doc ? (
          <div className="lc-story-text">
            <RichText doc={section.content_doc} fallbackText={body} />
          </div>
        ) : null}
        {href ? (
          <Link href={href} className={`lc-btn ${button.className}`} style={button.style} data-pc-button="">
            <span data-editor-field={field("ctaLabel")}>{label}</span>
            <ArrowUpRight aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </section>
  );
}
