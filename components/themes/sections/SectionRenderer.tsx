"use client";

import React from "react";
import type { PageSection } from "@/types/database";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import { lookRender, type PartLook } from "@/lib/pages/parts/look";
import { PageViewSlot } from "@/components/themes/shared/pageViews";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { HeroSection } from "./hero/index";
import { FeaturedProductsSection } from "./featured_products/index";
import { CategoryGridSection } from "./category_grid/index";
import { BrandStatementSection } from "./brand_statement/index";
import { NewsletterSection } from "./newsletter/index";
import {
  AnnouncementBarSection,
  ContactSection,
  CTABannerSection,
  FAQSection,
  ImageTextSection,
  LogoCloudSection,
  PromotionalBannerSection,
  PromoTilesSection,
  ServiceFeaturesSection,
  SocialGridSection,
  SpacerSection,
  TestimonialsSection,
  TextSection,
} from "./page_blocks/index";
import { GalleryBlock } from "./page_blocks/GalleryBlock";
import { TitleSection } from "./page_blocks/TitleSection";
import { FaqBlock } from "./page_blocks/FaqBlock";
import { ReviewsSection } from "./page_blocks/ReviewsSection";
import { LogoStripSection } from "./page_blocks/LogoStripSection";
import { NumbersBarSection } from "./page_blocks/NumbersBarSection";
import { IconRowBlock } from "./page_blocks/IconRowBlock";
import { TextStyleScope } from "@/components/themes/shared/TextStyleScope";

export function SectionRenderer({
  section,
  products,
  categories,
  currency,
  subdomain,
  isFirst,
}: {
  section: (PageSection & Record<string, any>) | Record<string, any>;
  /** The page's first headed part: its heading is the page title. */
  isFirst?: boolean;
  products?: any[];
  categories?: any[];
  currency?: string;
  subdomain?: string;
}) {
  const ctx = useStorefrontOptional();
  if (!section || section.enabled === false) return null;

  let content: React.ReactNode = null;
  switch (section.type) {
    case "announcement_bar":
      // Rendered above Header by ThemeFrame on every page
      return null;
    case "hero":
      content = <HeroSection settings={section} subdomain={subdomain} />;
      break;
    case "featured_products":
      content = (
        <FeaturedProductsSection
          settings={section}
          products={products}
          currency={currency}
          subdomain={subdomain}
        />
      );
      break;
    case "category_grid":
      content = <CategoryGridSection settings={section} categories={categories} />;
      break;
    case "brand_statement":
      content = <BrandStatementSection settings={section} />;
      break;
    case "service_features":
      content = <ServiceFeaturesSection section={section} />;
      break;
    case "logo_cloud":
      content = <LogoCloudSection section={section} />;
      break;
    case "collection_promo":
    case "promo_tiles":
      content = <PromoTilesSection section={section} />;
      break;
    case "promotional_banner":
      content = <PromotionalBannerSection section={section} />;
      break;
    case "newsletter":
      content = <NewsletterSection settings={section} />;
      break;
    case "social_grid":
    case "social_gallery":
      content = <SocialGridSection section={section} />;
      break;
    case "text":
    case "rich_text":
      content = <TextSection section={section as PageSection} />;
      break;
    case "image_text":
    case "image_with_text":
      content =
        section.variant === "banner" ? (
          <ImageTextSection section={section as PageSection} />
        ) : (
          <PageViewSlot view="story" data={{ section, isFirst }}>
            <ImageTextSection section={section as PageSection} />
          </PageViewSlot>
        );
      break;
    case "faq_accordion":
    case "faq":
      content = <FAQSection section={section as PageSection} />;
      break;
    case "faq_rows":
      content = <FaqBlock section={section as PageSection} />;
      break;
    case "contact_form":
      content = (
        <PageViewSlot view="contact" data={{ section }}>
          <ContactSection section={section as PageSection} />
        </PageViewSlot>
      );
      break;
    case "cta_banner":
      content = <CTABannerSection section={section as PageSection} />;
      break;
    case "testimonials":
      content = <TestimonialsSection section={section as PageSection} />;
      break;
    case "gallery":
      content = <GalleryBlock section={section as PageSection} />;
      break;
    case "spacer":
      content = <SpacerSection section={section as PageSection} />;
      break;
    case "title":
      content = <TitleSection section={section as PageSection} />;
      break;
    case "reviews":
      content = <ReviewsSection section={section as PageSection} />;
      break;
    case "logo_strip":
      content = <LogoStripSection section={section as PageSection} />;
      break;
    case "numbers_bar":
      content = <NumbersBarSection section={section as PageSection} />;
      break;
    case "icon_row":
      content = <IconRowBlock section={section as PageSection} />;
      break;
    case "header":
    case "footer":
      // Header and Footer are rendered by ThemeFrame
      return null;
    default:
      return null;
  }

  // Owner parts with a look set get a wrapper; parts without one render as before.
  const look = lookRender((section as PageSection).look as PartLook | undefined);
  if (look) {
    content = (
      <div className={look.className || undefined} style={look.style}>
        {content}
      </div>
    );
  }

  const sectionId = String(section.id || section.type || "").trim();
  return (
    <EditorSectionMarker
      sectionId={sectionId}
      label={typeof section.label === "string" ? section.label : undefined}
      isPreview={Boolean(ctx?.isPreview)}
    >
      <TextStyleScope section={section}>{content}</TextStyleScope>
    </EditorSectionMarker>
  );
}

export function ThemeSectionRenderer(props: {
  section: Record<string, any>;
  products?: any[];
  categories?: any[];
  currency?: string;
  subdomain?: string;
}) {
  return <SectionRenderer {...props} />;
}

export function PageSectionsRenderer({
  sections,
}: {
  sections: PageSection[];
}) {
  const first = (sections as Record<string, any>[]).find(
    (s) => s.enabled !== false && s.type !== "announcement_bar" && (s.heading || s.title)
  );
  return (
    <div className="page-sections">
      {sections.map((section) => (
        <SectionRenderer key={section.id} section={section} isFirst={section === first} />
      ))}
    </div>
  );
}
