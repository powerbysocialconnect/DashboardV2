import { withEditorMetadata } from "@/lib/themes/editorMetadata";
import type { ThemeDefinition } from "@/lib/themes/types";
import {
  createAnnouncementBarSection,
  createHeaderSection,
  createFeaturedProductsSection,
  createFooterSection,
  createNewsletterSection,
} from "@/lib/themes/sectionBuilders";
import { SAMPLE_FOOTER_LINE } from "@/lib/themes/footerLine";

/**
 * Core Theme — the default minimalist theme.
 * Fully schema-driven: 11 shared tokens and section fields with defaults
 * matching the original Core storefront rendering.
 */
const coreThemeBase: ThemeDefinition = {
  code: "core",
  name: "Core",
  version: 3,
  supportsReviews: true,
  description: "High-end minimalist theme. The default baseline for PixeoCommerce stores.",

  editableTokens: [
    { key: "background", label: "Background Color", type: "color", defaultValue: "#FFFFFF" },
    { key: "surface", label: "Surface Color", type: "color", defaultValue: "#FFFFFF" },
    { key: "text", label: "Text Color", type: "color", defaultValue: "#000000" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#9CA3AF" },
    { key: "accent", label: "Accent Color", type: "color", defaultValue: "#000000" },
    { key: "accentText", label: "Accent Text Color", type: "color", defaultValue: "#FFFFFF" },
    {
      key: "border",
      label: "Border Color",
      type: "color",
      defaultValue: "color-mix(in srgb, var(--pc-text) 5%, transparent)",
    },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Inter" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Inter" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "0" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "solid" },
  ],

  editableSections: [
    createAnnouncementBarSection({
      defaultEnabled: false,
      defaultText: "",
    }),

    createHeaderSection({ account: true,
      defaultLogoText: "",
      defaultSticky: true,
      supportsToggle: false,
    }),

    createFeaturedProductsSection({
      defaultHeading: "",
      defaultCtaLabel: "",
      defaultCtaLink: "/collections/all",
      defaultLimit: 12,
      defaultColumns: "4",
      variants: [
        { label: "Editorial Grid", value: "grid" },
        { label: "Compact Grid", value: "compact" },
      ],
      defaultVariant: "grid",
    }),

    // Off by default so existing Core stores do not gain a visible sign-up form.
    createNewsletterSection({
      defaultEnabled: false,
      defaultHeading: "Join the list",
      defaultSubheading: "Get news and new arrivals by email.",
      defaultButtonLabel: "Sign up",
      defaultBg: "",
      defaultTextColor: "",
      variants: [
        { label: "Split", value: "split" },
        { label: "Banner", value: "banner" },
      ],
      defaultVariant: "banner",
    }),

    createFooterSection({
      defaultBrandName: "",
      defaultBrandDescription: SAMPLE_FOOTER_LINE,
      defaultCopyright: "",
      supportsToggle: false,
      extraFields: [
        { key: "showSocialLinks", label: "Show Social Links", type: "boolean", defaultValue: true },
      ],
    }),
  ],

  uiStrings: {
    searchPlaceholder: "Search products",
  },

  brandingSpec: {
    logo: {
      recommendedSize: "500 × 200 px",
      maxWidth: 1000,
      maxHeight: 400,
      maxBytesMb: 5,
    },
    colorPresets: [
      { name: "Mono White", background: "#FFFFFF", surface: "#FFFFFF", text: "#000000", accent: "#000000", accentText: "#FFFFFF" },
      { name: "Obsidian", background: "#0F0F10", surface: "#18181B", text: "#F4F4F5", accent: "#FFFFFF", accentText: "#0F0F10" },
      { name: "Stone", background: "#F7F6F2", surface: "#EFECE6", text: "#1C1917", accent: "#1C1917", accentText: "#F7F6F2" },
      { name: "Slate Ink", background: "#F8FAFC", surface: "#F1F5F9", text: "#0F172A", accent: "#1E293B", accentText: "#FFFFFF" },
      { name: "Warm Sand", background: "#FAF7F2", surface: "#F2ECE1", text: "#231F20", accent: "#8C5E3C", accentText: "#FFFFFF" },
      { name: "Forest", background: "#F4F6F4", surface: "#E8EDE8", text: "#142419", accent: "#1F4D2E", accentText: "#FFFFFF" },
    ],
  },
};

/** Plain labels, hints and Simple/Advanced levels (lib/themes/editorMetadata.ts). */
export const coreTheme: ThemeDefinition = withEditorMetadata(coreThemeBase);

export const theme = coreTheme;
export default coreTheme;
