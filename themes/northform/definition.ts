import type { ThemeDefinition, ThemeSectionDefinition } from "@/lib/themes/types";
import { withEditorMetadata } from "@/lib/themes/editorMetadata";
import {
  createAnnouncementBarSection,
  createHeaderSection,
  createHeroSection,
  createFeaturedProductsSection,
  createBrandStatementSection,
  createServiceFeaturesSection,
  createNewsletterSection,
  createFooterSection,
  withFieldDefaults,
} from "@/lib/themes/sectionBuilders";

/**
 * The shared builders make one fixed id per section type. Northform repeats
 * banners and product grids, so each repeat gets its own id and plain label here
 * (theme-local, shared builders untouched).
 */
const BANNER_LAYOUTS = [
  { label: "Editorial", value: "editorial" },
  { label: "Centered", value: "centered" },
  { label: "Split", value: "split" },
  { label: "Minimal", value: "minimal" },
];

const PRODUCT_LAYOUTS = [
  { label: "Editorial Carousel", value: "editorial" },
  { label: "Grid", value: "grid" },
  { label: "Compact", value: "compact" },
];

function bannerExtras(focus: "left" | "center" | "right") {
  return [
    {
      key: "focusPoint",
      label: "Focus point",
      type: "select" as const,
      level: "advanced" as const,
      group: "layout" as const,
      hint: "Which part of the picture stays in view on a phone, where the sides get cropped.",
      defaultValue: focus,
      options: [
        { label: "Left", value: "left" },
        { label: "Centre", value: "center" },
        { label: "Right", value: "right" },
      ],
    },
  ];
}

function named(section: ThemeSectionDefinition, id: string, label: string): ThemeSectionDefinition {
  return { ...section, id, label };
}

/**
 * NorthForm Theme — modern editorial streetwear & apparel storefront.
 * Fully token-driven with currency-neutral defaults.
 */
const northformThemeBase: ThemeDefinition = {
  code: "northform",
  name: "NorthForm",
  version: 3,
  description:
    "High-contrast monochrome editorial streetwear theme with full-bleed campaign imagery and serif display typography.",

  editableTokens: [
    { key: "background", label: "Page Background", type: "color", defaultValue: "#FFFFFF" },
    { key: "surface", label: "Surface / Card Background", type: "color", defaultValue: "#F7F7F7" },
    { key: "text", label: "Body Text Color", type: "color", defaultValue: "#111111" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#6B6B6B" },
    { key: "accent", label: "Accent Color", type: "color", defaultValue: "#111111" },
    { key: "accentText", label: "Accent Text Color", type: "color", defaultValue: "#FFFFFF" },
    { key: "border", label: "Border Color", type: "color", defaultValue: "#E5E5E5" },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Playfair Display" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Manrope" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "12" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "pill" },
  ],

  editableSections: [
    createAnnouncementBarSection({
      defaultEnabled: true,
      defaultText: "Welcome to our store",
    }),

    createHeaderSection({
      defaultLogoText: "",
      defaultSticky: true,
      supportsToggle: false,
    }),

    named(
      createHeroSection({
        defaultHeading: "The new collection",
        defaultSubheading: "",
        defaultCtaLabel: "Shop all",
        defaultCtaLink: "/collections/all",
        variants: BANNER_LAYOUTS,
        defaultVariant: "editorial",
        extraFields: bannerExtras("left"),
      }),
      "hero",
      "Banner 1"
    ),

    named(
      createFeaturedProductsSection({
        defaultHeading: "New arrivals",
        defaultCtaLabel: "View all",
        defaultCtaLink: "/collections/all",
        defaultLimit: 4,
        defaultColumns: "4",
        variants: PRODUCT_LAYOUTS,
        defaultVariant: "editorial",
      }),
      "featured_products",
      "Products 1"
    ),

    named(
      createHeroSection({
        description: "A second full-width banner.",
        defaultHeading: "Explore the collection",
        defaultSubheading: "",
        defaultCtaLabel: "Shop all",
        defaultCtaLink: "/collections/all",
        variants: BANNER_LAYOUTS,
        defaultVariant: "editorial",
        extraFields: bannerExtras("right"),
      }),
      "campaign_banner_2",
      "Banner 2"
    ),

    named(
      createFeaturedProductsSection({
        defaultHeading: "More to explore",
        defaultCtaLabel: "View all",
        defaultCtaLink: "/collections/all",
        defaultLimit: 4,
        defaultColumns: "4",
        variants: PRODUCT_LAYOUTS,
        defaultVariant: "editorial",
      }),
      "featured_products_2",
      "Products 2"
    ),

    named(
      createHeroSection({
        description: "A closing full-width banner.",
        defaultHeading: "New season",
        defaultSubheading: "",
        defaultCtaLabel: "Shop all",
        defaultCtaLink: "/collections/all",
        variants: BANNER_LAYOUTS,
        defaultVariant: "editorial",
        extraFields: bannerExtras("center"),
      }),
      "campaign_banner_3",
      "Banner 3"
    ),

    createBrandStatementSection({
      defaultHeading: "About our store",
      defaultBody: "Browse everything we have in one place.",
    }),

    createServiceFeaturesSection({
      defaultEnabled: false,
      defaults: [
        { title: "New arrivals", subtitle: "" },
        { title: "Shop the collection", subtitle: "" },
      ],
    }),

    createNewsletterSection({
      defaultEnabled: false,
      defaultHeading: "Join our newsletter",
      defaultSubheading: "Get news from us by email.",
      defaultButtonLabel: "Subscribe",
    }),

    createFooterSection({
      defaultBrandName: "",
      defaultBrandDescription: "",
      defaultCopyright: "",
      supportsToggle: false,
    }),
  ],

  uiStrings: {
    goToCheckout: "Proceed to Checkout",
  },

  brandingSpec: {
    logo: {
      recommendedSize: "500 × 160 px",
      maxWidth: 1000,
      maxHeight: 400,
      maxBytesMb: 5,
    },
    hero: {
      recommendedSize: "1920 × 1080 px",
      aspectRatio: "16:9",
      mobileRecommendedSize: "1080 × 1350 px",
      mobileAspectRatio: "4:5",
    },
    colorPresets: [
      { name: "Monochrome Ink", background: "#FFFFFF", surface: "#F7F7F7", text: "#111111", accent: "#111111", accentText: "#FFFFFF" },
      { name: "Chalk & Slate", background: "#FAFAFA", surface: "#F0F0F0", text: "#141414", accent: "#27272A", accentText: "#FFFFFF" },
      { name: "Stone & Olive", background: "#F7F6F2", surface: "#ECEAE3", text: "#181815", accent: "#3F4A3C", accentText: "#FFFFFF" },
      { name: "Noir", background: "#0E0E0E", surface: "#1A1A1A", text: "#F5F5F5", accent: "#FFFFFF", accentText: "#111111" },
    ],
  },
};

export const theme = withEditorMetadata(northformThemeBase);

export default theme;
