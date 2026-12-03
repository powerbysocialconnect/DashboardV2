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
    }),
  ],
};

export const theme = glowingTheme;
export default glowingTheme;
