import type { ThemeDefinition } from "@/lib/themes/types";
import {
  createAnnouncementBarSection,
  createHeaderSection,
  createHeroSection,
  createBrandStatementSection,
  createServiceFeaturesSection,
  createLogoCloudSection,
  createPromoTilesSection,
  createFeaturedProductsSection,
  createNewsletterSection,
  createSocialGallerySection,
  createFooterSection,
} from "@/lib/themes/sectionBuilders";

/**
 * Glowing Theme — editorial skincare & lifestyle theme.
 * Fully token-driven with currency-neutral defaults.
 */
export const glowingTheme: ThemeDefinition = {
  code: "glowing",
  name: "Glowing",
  version: 3,
  supportsReviews: true,
  description:
    "An elegant, editorial theme with warm tones, serif typography, and soft rounded cards.",
  minPlan: "Premium Store",

  editableTokens: [
    { key: "background", label: "Page Background", type: "color", defaultValue: "#F5F1EB" },
    { key: "surface", label: "Surface / Card Background", type: "color", defaultValue: "#EDE8E0" },
    { key: "text", label: "Body Text Color", type: "color", defaultValue: "#111111" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#6B655E" },
    { key: "accent", label: "Accent Color", type: "color", defaultValue: "#C8B28A" },
    { key: "accentText", label: "Accent Text Color", type: "color", defaultValue: "#111111" },
    {
      key: "border",
      label: "Border Color",
      type: "color",
      defaultValue: "color-mix(in srgb, var(--pc-text) 10%, transparent)",
    },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Cormorant Garamond" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Inter" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "16" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "pill" },
  ],

  editableSections: [
    createAnnouncementBarSection({
      defaultText: "Complimentary shipping on qualifying orders",
    }),

    createHeaderSection({
      defaultLogoText: "",
      defaultSticky: true,
      supportsToggle: false,
    }),

    createHeroSection({
      defaultHeading: "",
      defaultSubheading: "Thoughtfully crafted pieces designed to elevate your everyday ritual.",
      defaultCtaLabel: "Shop Collection",
      defaultCtaLink: "/collections/all",
      variants: [
        { label: "Split", value: "split" },
        { label: "Centered", value: "centered" },
        { label: "Minimal", value: "minimal" },
      ],
      defaultVariant: "split",
    }),

    createBrandStatementSection({
      defaultHeading: '"Elevated quality, crafted for daily life"',
      defaultBody:
        "Every item in our catalog is selected for lasting craftsmanship, clean materials, and timeless design.",
    }),

    createServiceFeaturesSection({
      defaults: [
        { title: "Complimentary Shipping", subtitle: "On qualifying orders" },
        { title: "Easy Returns", subtitle: "30-day return policy" },
        { title: "Clean Materials", subtitle: "Thoughtfully sourced" },
        { title: "Secure Payment", subtitle: "100% secure checkout" },
      ],
    }),

    createLogoCloudSection({
      defaultEnabled: false,
      defaultHeading: "As Seen In",
    }),

    createPromoTilesSection({
      defaultEnabled: false,
    }),

    createFeaturedProductsSection({
      defaultHeading: "Featured Products",
      defaultCtaLabel: "View All",
      defaultCtaLink: "/collections/all",
      defaultLimit: 12,
      defaultColumns: "4",
      variants: [
        { label: "Editorial Grid", value: "grid" },
        { label: "Compact Grid", value: "compact" },
      ],
      defaultVariant: "grid",
    }),

    createNewsletterSection({
      defaultEnabled: false,
      defaultHeading: "Good emails",
      defaultSubheading: "Sign up for our newsletter for early access to new arrivals.",
      defaultButtonLabel: "Subscribe",
    }),

    createSocialGallerySection({
      defaultEnabled: false,
      defaultHeading: "Follow Us",
      defaultHandle: "",
      imageCount: 6,
    }),

    createFooterSection({
      defaultBrandName: "",
      defaultBrandDescription: "",
      defaultCopyright: "",
      supportsToggle: false,
      extraFields: [
        { key: "showSocialLinks", label: "Show Social Links", type: "boolean", defaultValue: true },
      ],
    }),
  ],

  brandingSpec: {
    logo: {
      recommendedSize: "500 × 200 px",
      maxWidth: 1000,
      maxHeight: 400,
      maxBytesMb: 5,
    },
    hero: {
      recommendedSize: "1920 × 800 px",
      aspectRatio: "2.4:1",
      mobileRecommendedSize: "1080 × 1350 px",
      mobileAspectRatio: "4:5",
    },
    colorPresets: [
      { name: "Warm Cream", background: "#F5F1EB", surface: "#EDE8E0", text: "#111111", accent: "#C8B28A", accentText: "#111111" },
      { name: "Rose Clay", background: "#FAF4F2", surface: "#F2E6E2", text: "#241917", accent: "#B87A6D", accentText: "#FFFFFF" },
      { name: "Sage Linen", background: "#F3F5F1", surface: "#E6EBE2", text: "#192018", accent: "#6F8268", accentText: "#FFFFFF" },
      { name: "Espresso", background: "#1C1815", surface: "#26211D", text: "#F5F1EB", accent: "#C8B28A", accentText: "#1C1815" },
      { name: "Ivory Gold", background: "#FFFDF9", surface: "#F6F1E7", text: "#1A1815", accent: "#A68952", accentText: "#FFFFFF" },
      { name: "Oatmeal", background: "#F4EFE6", surface: "#EAE2D3", text: "#1F1D1A", accent: "#1F1D1A", accentText: "#F4EFE6" },
    ],
  },
};

export const theme = glowingTheme;
export default glowingTheme;
