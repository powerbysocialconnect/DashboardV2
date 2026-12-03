import type { ThemeDefinition } from "@/lib/themes/types";
import {
  createAnnouncementBarSection,
  createHeaderSection,
  createHeroSection,
  createFeaturedProductsSection,
  createFooterSection,
} from "@/lib/themes/sectionBuilders";

/**
 * Core Theme — the default minimalist theme.
 * Fully schema-driven: 11 shared tokens and section fields with defaults
 * matching the original Core storefront rendering.
 */
export const coreTheme: ThemeDefinition = {
  code: "core",
  name: "Core",
  version: 3,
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

    createHeaderSection({
      defaultLogoText: "",
      defaultSticky: true,
      supportsToggle: false,
    }),

    createHeroSection({
      defaultEnabled: false,
      defaultHeading: "",
      defaultSubheading: "",
      defaultCtaLabel: "Shop Now",
      defaultCtaLink: "/collections/all",
      variants: [
        { label: "Centered", value: "centered" },
        { label: "Split", value: "split" },
        { label: "Minimal", value: "minimal" },
      ],
      defaultVariant: "centered",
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
};

export const theme = coreTheme;
export default coreTheme;
