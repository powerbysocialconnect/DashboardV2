"use client";

/** Our story: an owner page's picture-and-text part, drawn the Peg & Gable way. */
import { PageHeading } from "@/components/themes/shared/PageHeading";
import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";
import { buttonColourProps, ownerButtonColour, readButtonColour, SECOND_LOOK } from "@/lib/themes/buttonColours";
import { RichText } from "@/components/themes/sections/page_blocks/RichText";

export default function StoryPage({ section }: PageViewData["story"]) {
  const { isPreview, settings } = useStorefront();
  const link = useStoreLink();
  const words = useKitSection("story_page");
  const image = str(section.image_url) || str(section.image);
  const body = str(section.content) || str(section.body);
  const eyebrow = typeof section.eyebrow === "string" ? section.eyebrow : str(words.eyebrow);
  const ctaLabel = str(section.ctaLabel);
  const ctaLink = str(section.ctaLink) || "/collections/all";
  const right = (section.image_position ?? section.imagePosition) === "right";
  const button = buttonColourProps(section, "ctaLabel", "main", SECOND_LOOK);
  const filled = readButtonColour(section, "ctaLabel").fill ?? ownerButtonColour((settings as any)?.buttonFill, "buttonFill");
  const field = (name: string) => (isPreview ? name : undefined);

  return (
    <section className={`pg-story kit-wrap${right ? " pg-story-right" : ""}${image ? "" : " pg-story-plain"}`}>
      {image ? (
        <span className="pg-story-photo">
          <img src={image} alt={str(section.image_alt) || str(section.imageAlt)} />
        </span>
      ) : null}
      <div className="pg-story-words">
        {eyebrow ? <p className="pg-meta-line">{eyebrow}</p> : null}
        {str(section.heading) ? (
          <PageHeading className="pg-page-title pc-heading" data-editor-field={field("heading")}>
            {str(section.heading)}
          </PageHeading>
        ) : null}
        {body || section.content_doc ? (
          <div className="pg-story-text">
            <RichText doc={section.content_doc} fallbackText={body} />
          </div>
        ) : null}
        {ctaLabel ? (
          <Link
            className={`pg-story-link ${filled ? "" : "pg-story-default "}${button.className}`}
            style={filled ? { ...button.style, paddingInline: 20, borderBottomColor: "transparent" } : button.style}
            data-pc-button=""
            href={ctaLink.startsWith("http") ? ctaLink : link(ctaLink)}>
            <span data-editor-field={field("ctaLabel")}>{ctaLabel}</span>
            <ArrowRight aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </section>
  );
}
