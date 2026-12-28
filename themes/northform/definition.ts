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
import { SAMPLE_FOOTER_LINE } from "@/lib/themes/footerLine";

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
  supportsWishlist: true,
  supportsReviews: true,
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

    createHeaderSection({ account: true,
      defaultLogoText: "",
      defaultSticky: true,
      supportsToggle: false,
      wishlist: true,
    }),

    named(
      createHeroSection({
        defaultHeading: "",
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
        defaultHeading: "",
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
        defaultHeading: "",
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
      defaultBrandDescription: SAMPLE_FOOTER_LINE,
      defaultCopyright: "",
      supportsToggle: false,
    }),
  ],

  uiStrings: {
    goToCheckout: "Proceed to Checkout",
    searchPlaceholder: "Search products",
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

/**
 * Northform's own words, laid over the shared plain metadata. They run AFTER
 * withEditorMetadata so they win, and they follow what Northform really draws:
 * the first-page order, which line each field changes, and no field that Northform's
 * own banner, product row, header or footer ignores.
 */
const BANNER_COPY: Record<string, { label: string; hint: string; description: string; sample: string; demoEyebrow: string; demoHeading: string; image: string }> = {
  hero: {
    label: "Main banner",
    hint: "The first big picture people see.",
    description: "A big picture across the page, with text on top.",
    sample: "The new collection",
    demoEyebrow: "The new collection",
    demoHeading: "The Legacy Capsule",
    image: "/themes/northform/legacy-campaign.webp",
  },
  campaign_banner_2: {
    label: "Second banner",
    hint: "A second big picture further down the page.",
    description: "A big picture across the page, with text on top.",
    sample: "Explore the collection",
    demoEyebrow: "The lookbook",
    demoHeading: "Field notes",
    image: "/themes/northform/lookbook-campaign.webp",
  },
  campaign_banner_3: {
    label: "Closing banner",
    hint: "A last big picture near the bottom of the page.",
    description: "A big picture across the page, with text on top.",
    sample: "New season",
    demoEyebrow: "Independent spirit, always",
    demoHeading: "Creator's Club Vol. 3",
    image: "/themes/northform/creator-campaign.webp",
  },
};

const PRODUCT_COPY: Record<string, { label: string; hint: string }> = {
  featured_products: { label: "Products", hint: "A row of your products under the main banner." },
  featured_products_2: {
    label: "More products",
    hint: "A second row of products. It only shows when you have enough products to fill it.",
  },
};

/** Fields the Northform editorial banner and product row do not draw (other layouts do). */
const BANNER_OTHER_LAYOUT_ONLY = ["insetImage", "imageShape", "panelColor", "imageSide", "splitRatio", "cardPosition", "cardColor", "overlayPosition"];
const PRODUCTS_OTHER_LAYOUT_ONLY = ["columns", "cardLayout", "showQuickAdd", "quickAddLabel", "showSaleBadge", "carousel", "showArrows"];
/** The header and footer here do not draw these. */
const HEADER_UNUSED = ["iconStyle", "searchLabel", "bagLabel"];

/** Put the listed fields first, in preview order; the rest keep their order after them. */
function inPreviewOrder(section: ThemeSectionDefinition, keys: string[]): ThemeSectionDefinition {
  const rank = (k: string) => {
    const i = keys.indexOf(k);
    return i === -1 ? keys.length : i;
  };
  return { ...section, fields: section.fields.map((f, i) => ({ f, i })).sort((a, b) => rank(a.f.key) - rank(b.f.key) || a.i - b.i).map((x) => x.f) };
}

function northformCopy(section: ThemeSectionDefinition): ThemeSectionDefinition {
  const banner = BANNER_COPY[section.id];
  if (section.type === "hero" && banner) {
    const fields = section.fields
      .map((f) => {
        // The demo photo is the schema default, so the editor can show it as the sample picture.
        if (f.key === "desktopImage") return { ...f, defaultValue: banner.image };
        if (f.key === "eyebrow") {
          return {
            ...f,
            label: "Small line above the headline",
            level: "simple" as const,
            defaultValue: banner.demoEyebrow,
            hint: "Shown above the main headline. Clear to hide.",
            placeholder: banner.demoEyebrow,
          };
        }
        if (f.key === "overlayHeading") {
          return {
            ...f,
            label: "Big headline",
            defaultValue: banner.demoHeading,
            hint: "Main headline across the banner.",
            placeholder: banner.demoHeading,
          };
        }
        if (f.key === "overlaySubheading") {
          return {
            ...f,
            label: "Text under the headline",
            hint: "Optional short line under the headline.",
            placeholder: "Optional",
          };
        }
        if (f.key === "mobileImage") return { ...f, level: "advanced" as const };
        if (BANNER_OTHER_LAYOUT_ONLY.includes(f.key)) {
          return { ...f, visibleWhen: { field: "variant", notEquals: "editorial" } };
        }
        return f;
      });
    return inPreviewOrder(
      { ...section, label: banner.label, hint: banner.hint, description: banner.description, fields },
      ["variant", "desktopImage", "mobileImage", "eyebrow", "overlayHeading", "overlaySubheading", "ctaLabel", "ctaLink", "focusPoint"]
    );
  }

  const products = PRODUCT_COPY[section.id];
  if (section.type === "featured_products" && products) {
    const fields = section.fields.map((f) =>
      PRODUCTS_OTHER_LAYOUT_ONLY.includes(f.key)
        ? { ...f, visibleWhen: { field: "variant", notEquals: "editorial" } }
        : f
    );
    return inPreviewOrder(
      { ...section, label: products.label, hint: products.hint, fields },
      ["variant", "heading", "sourceType", "categoryId", "productIds", "limit", "sortBy", "ctaLabel", "ctaLink"]
    );
  }

  if (section.type === "header") {
    return { ...section, fields: section.fields.filter((f) => !HEADER_UNUSED.includes(f.key)) };
  }
  return section;
}

const withNorthformCopy = (t: ThemeDefinition): ThemeDefinition => ({
  ...t,
  editableSections: t.editableSections.map(northformCopy),
});

export const theme = withNorthformCopy(withEditorMetadata(northformThemeBase));

export default theme;
