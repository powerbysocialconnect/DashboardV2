"use client";

import React from "react";
import type { PageSection } from "@/types/database";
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

export function SectionRenderer({
  section,
  products,
  categories,
  currency,
  subdomain,
}: {
  section: (PageSection & Record<string, any>) | Record<string, any>;
  products?: any[];
  categories?: any[];
  currency?: string;
  subdomain?: string;
}) {
  if (!section || section.enabled === false) return null;

  switch (section.type) {
    case "announcement_bar":
      // Rendered above Header by ThemeFrame on every page
      return null;
    case "hero":
      return <HeroSection settings={section} subdomain={subdomain} />;
    case "featured_products":
      return (
        <FeaturedProductsSection
          settings={section}
          products={products}
          currency={currency}
          subdomain={subdomain}
        />
      );
    case "category_grid":
      return <CategoryGridSection settings={section} categories={categories} />;
    case "brand_statement":
      return <BrandStatementSection settings={section} />;
    case "service_features":
      return <ServiceFeaturesSection section={section} />;
    case "logo_cloud":
      return <LogoCloudSection section={section} />;
    case "collection_promo":
    case "promo_tiles":
      return <PromoTilesSection section={section} />;
    case "promotional_banner":
      return <PromotionalBannerSection section={section} />;
    case "newsletter":
      return <NewsletterSection settings={section} />;
    case "social_grid":
    case "social_gallery":
      return <SocialGridSection section={section} />;
    case "text":
    case "rich_text":
      return <TextSection section={section as PageSection} />;
    case "image_text":
    case "image_with_text":
      return <ImageTextSection section={section as PageSection} />;
    case "faq_accordion":
    case "faq":
      return <FAQSection section={section as PageSection} />;
    case "contact_form":
      return <ContactSection section={section as PageSection} />;
    case "cta_banner":
      return <CTABannerSection section={section as PageSection} />;
    case "testimonials":
      return <TestimonialsSection section={section as PageSection} />;
    case "spacer":
      return <SpacerSection section={section as PageSection} />;
    case "header":
    case "footer":
      // Header and Footer are rendered by ThemeFrame
      return null;
    default:
      return null;
  }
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
  return (
    <div className="page-sections">
      {sections.map((section) => (
        <SectionRenderer key={section.id} section={section} />
      ))}
    </div>
  );
}
