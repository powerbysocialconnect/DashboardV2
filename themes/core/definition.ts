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
      { name: "Mono White", background: "#FFFFFF", surface: "#FFFFFF", text: "#000000", accent: "#000000", accentText: "#FFFFFF" },
      { name: "Obsidian", background: "#0F0F10", surface: "#18181B", text: "#F4F4F5", accent: "#FFFFFF", accentText: "#0F0F10" },
      { name: "Stone", background: "#F7F6F2", surface: "#EFECE6", text: "#1C1917", accent: "#1C1917", accentText: "#F7F6F2" },
      { name: "Slate Ink", background: "#F8FAFC", surface: "#F1F5F9", text: "#0F172A", accent: "#1E293B", accentText: "#FFFFFF" },
      { name: "Warm Sand", background: "#FAF7F2", surface: "#F2ECE1", text: "#231F20", accent: "#8C5E3C", accentText: "#FFFFFF" },
      { name: "Forest", background: "#F4F6F4", surface: "#E8EDE8", text: "#142419", accent: "#1F4D2E", accentText: "#FFFFFF" },
    ],
  },
};

export const theme = coreTheme;
export default coreTheme;
