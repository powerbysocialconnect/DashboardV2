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
import { PageTitleProvider } from "@/components/themes/shared/PageHeading";
import { pageTitleSection } from "@/lib/pages/pageTitle";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { shouldHideBookButtons, withoutBookButtons } from "@/lib/bookings/sectionLinks";

export function SectionRenderer({
  section: savedSection,
  products,
  categories,
  currency,
  subdomain,
  isTitle,
}: {
  section: (PageSection & Record<string, any>) | Record<string, any>;
  /** Set for an owner page's parts: true on the one whose heading is the page title. */
  isTitle?: boolean;
  products?: any[];
  categories?: any[];
  currency?: string;
  subdomain?: string;
}) {
  const ctx = useStorefrontOptional();
  if (!savedSection || savedSection.enabled === false) return null;
  // Bookings are off: a saved button to /book hides instead of opening a missing page.
  const section = shouldHideBookButtons(ctx) ? withoutBookButtons(savedSection) : savedSection;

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
          <PageViewSlot view="story" data={{ section }}>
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
      section={section}
    >
      <TextStyleScope section={section}>
        {isTitle === undefined ? content : <PageTitleProvider value={isTitle}>{content}</PageTitleProvider>}
      </TextStyleScope>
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
  title,
  titleElsewhere,
  singleTitle,
}: {
  sections: PageSection[];
  /** The page's name: read aloud as its h1 when no part shows a heading. */
  title?: string;
  /** Something else on the page already carries the h1. */
  titleElsewhere?: boolean;
  /**
   * One h1 per page, on its first shown heading. Only for themes drawn for it: other themes
   * style headings by tag, so their parts keep their own levels.
   */
  singleTitle?: boolean;
}) {
  const ctx = useStorefrontOptional();
  const picks = Boolean(singleTitle && !titleElsewhere);
  const first = picks
    ? pageTitleSection(sections, {
        isPreview: Boolean(ctx?.isPreview),
        siteMode: Boolean(ctx?.isSiteMode || isSiteModeStore(ctx?.store)),
        categories: ctx?.categories,
      })
    : undefined;
  return (
    <div className="page-sections">
      {picks && !first && title ? <h1 className="sr-only">{title}</h1> : null}
      {sections.map((section) => (
        <SectionRenderer key={section.id} section={section} isTitle={singleTitle ? section === first : undefined} />
      ))}
    </div>
  );
}
