/**
 * PixeoCommerce V2 — Schema-Driven Theme Definitions
 *
 * Every theme exports a ThemeDefinition. The admin UI auto-generates
 * a grouped field editor from this schema. No hardcoded forms per theme.
 *
 * ADDING A NEW THEME:
 *  1. Create lib/themes/definitions/<name>.ts
 *  2. Use sectionBuilders.ts helpers where possible
 *  3. Import + register in lib/themes/registry.ts
 */

import type { UIStrings } from "./uiStrings";
import type { CartDrawerConfig, ProductPageConfig } from "./storefrontConfig";

// ─── Field types ──────────────────────────────────────────────────────────────

export type ThemeFieldType =
  | "text"
  | "textarea"
  | "richtext"
  | "font"
  | "image"
  | "url"
  | "boolean"
  | "number"
  | "select"
  | "color"
  | "category"
  | "product_multi"
  | "repeater";

export interface ThemeFieldOption {
  label: string;
  value: string;
}

export interface ThemeFieldDefinition {
  key: string;
  label: string;
  type: ThemeFieldType;
  required?: boolean;
  defaultValue?: unknown;
  placeholder?: string;
  helpText?: string;

  options?: ThemeFieldOption[];

  /** Validation: text / textarea / richtext */
  maxLength?: number;
  minLength?: number;

  /** Validation: number */
  min?: number;
  max?: number;
  step?: number;

  /**
   * Repeater support: defines the shape of each item in a list.
   * Only applies when type === "repeater".
   * Value is stored as an array of objects, each keyed by itemFields[].key.
   */
  itemFields?: ThemeFieldDefinition[];

  /** Max items for a repeater field */
  maxItems?: number;
}

// ─── Token (global design variable) ─────────────────────────────────────────

export interface ThemeTokenDefinition {
  key: string;
  label: string;
  type: "color" | "text" | "font" | "select";
  defaultValue?: string;
  helpText?: string;
  options?: ThemeFieldOption[];
}

// ─── Section (grouped block of fields) ──────────────────────────────────────

export interface ThemeSectionDefinition {
  id: string;
  type: string;
  label: string;
  description?: string;
  fields: ThemeFieldDefinition[];
  /** If true, the admin editor shows an Enable/Disable toggle. Defaults to true. */
  supportsToggle?: boolean;
  /** Default enabled state when no stored value exists. Defaults to true. */
  defaultEnabled?: boolean;
}

// ─── Full theme definition ──────────────────────────────────────────────────

export interface ThemeColorPreset {
  name: string;
  background: string;
  text: string;
  accent: string;
  surface?: string;
  accentText?: string;
}

export interface ThemeBrandingSpec {
  logo: {
    recommendedSize: string;
    maxWidth?: number;
    maxHeight?: number;
    maxBytesMb?: number;
  };
  hero: {
    recommendedSize: string;
    aspectRatio: string;
    mobileRecommendedSize?: string;
    mobileAspectRatio?: string;
  };
  colorPresets: ThemeColorPreset[];
}

/**
 * Branding spec declared by a theme package. Themes without a hero section
 * (for example Core) omit `hero`; a theme that declares a hero section must
 * supply it.
 */
export interface ThemeBrandingDefinition extends Omit<ThemeBrandingSpec, "hero"> {
  hero?: ThemeBrandingSpec["hero"];
}

export interface ThemeDefinition {
  code: string;
  name: string;
  version: number;
  description?: string;
  thumbnail?: string;
  minPlan?: string;
  supportsReviews?: boolean;
  /** Device-only wishlist: hearts on product cards and pages, header count, /wishlist page. */
  supportsWishlist?: boolean;
  /** "editorial" = sentence-case serif headings, left-aligned cards (see components/themes/shared/editorial.css) */
  typography?: "display" | "editorial";
  productPage?: Partial<ProductPageConfig>;
  cartDrawer?: Partial<CartDrawerConfig>;
  editableTokens?: ThemeTokenDefinition[];
  editableSections: ThemeSectionDefinition[];
  uiStrings?: Partial<UIStrings>;
  brandingSpec?: ThemeBrandingDefinition;
  /**
   * Labels of sample links that open the store's own page ("Delivery", "Contacts", ...).
   * When the theme is applied, each missing page is created with editable starter text
   * (lib/themes/starterPages.ts). Labels must have starter text there.
   */
  starterPages?: readonly string[];
}

// ─── Persisted config shape (stored in store_theme_configs.theme_settings) ──

export interface ThemeConfigData {
  themeCode: string;
  version: number;
  tokens: Record<string, unknown>;
  sections: Record<string, ThemeSectionConfigData>;
  sectionOrder?: string[];
}

export interface ThemeSectionConfigData {
  enabled?: boolean;
  [fieldKey: string]: unknown;
}

// ─── Resolved config (schema defaults merged with stored values) ────────────

export interface ResolvedThemeConfig {
  themeCode: string;
  version: number;
  tokens: Record<string, unknown>;
  sections: Record<string, ResolvedSectionConfig>;
}

export interface ResolvedSectionConfig {
  enabled: boolean;
  [fieldKey: string]: unknown;
}
