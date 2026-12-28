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
  | "category_link"
  | "category_pick"
  | "category_list"
  | "product_pick"
  | "product_multi"
  | "post_multi"
  | "repeater";

export type FieldLevel = "simple" | "advanced";
export type FieldGroup = "content" | "layout" | "style";
export type EditorZone = "header" | "page" | "footer";
export type EditorPageType = "home" | "shop" | "product" | "cart" | "contact" | "page" | "about" | "services" | "work" | "blog" | "menu" | "visit";

export interface FieldVisibilityCondition {
  /** Sibling field key in the same section (or repeater item) */
  field: string;
  /** Show when sibling value strictly equals this value */
  equals?: unknown;
  /** Show when sibling value does NOT equal this value */
  notEquals?: unknown;
  /** Show when sibling value is included in this list */
  in?: unknown[];
}

export interface SectionHelpTip {
  /** Short plain-English tip shown in the "?" popover */
  text: string;
  /** Optional 30-second GIF or short video URL (local asset under /help/) */
  mediaUrl?: string;
}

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
  /** One-line plain-English hint shown under the input (preferred over helpText) */
  hint?: string;
  /** Legacy alias for hint; still supported by the editor */
  helpText?: string;

  /** Simple mode (default) vs Advanced switch */
  level?: FieldLevel;
  /** Settings panel grouping inside a section */
  group?: FieldGroup;
  /** Conditional visibility: hides field when condition is not met */
  visibleWhen?: FieldVisibilityCondition;
  /** Restrict which editor page tabs show this field (e.g., ["home"] for Home-only fields in a shared section). */
  pages?: EditorPageType[];
  /** Marks default sample content so UI can show "Sample: replace with your own". Without isDemo, a live website shows it too. */
  isSample?: boolean;
  /** Demo words: a live website never shows the untouched default (see ./demoFields). */
  isDemo?: boolean;
  /** What a live website shows instead of an isDemo default; nothing when absent. */
  liveValue?: string;
  /** A made-up address or place: a live site leaves the untouched default out (see ./sampleContact). */
  sampleContact?: boolean;
  /** When true on a url field, render a plain web address input instead of the internal LinkPicker. */
  plainUrl?: boolean;
  /** Optional sibling key storing per-product photo override URLs (`Record<productId, url>`) for `product_multi`. */
  photoOverrideKey?: string;
  /** Optional one-click replacement action for sample content */
  sampleAction?: "use_my_products" | "use_my_categories";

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

  /**
   * On a button's text field: the editor adds a "Button colour" choice under it
   * (Use theme colours / Custom). The matching fields are added by withButtonColours.
   */
  buttonColour?: boolean;
  /** Set on the fields withButtonColours adds; the editor draws them as one compact control. */
  isButtonColourField?: boolean;
  /** Set on legacy section-level colour fields handled by the unified Section colours group. */
  isSectionColourField?: boolean;
}

// ─── Token (global design variable) ─────────────────────────────────────────

export interface ThemeTokenDefinition {
  key: string;
  label: string;
  type: "color" | "text" | "font" | "select" | "image";
  defaultValue?: string;
  helpText?: string;
  options?: ThemeFieldOption[];
  /** Editor only: the real colour a button setting on Auto shows (set from the theme's button looks). */
  autoSwatchHex?: string;
}

/** A theme colour a button uses when its setting is on Auto ("transparent" = outline). */
export type ThemeButtonColourRef = "background" | "surface" | "text" | "accent" | "accentText" | "transparent";

/** What one kind of button really looks like in a theme, and what to tell the owner about it. */
export interface ThemeButtonLook {
  fill: ThemeButtonColourRef;
  text: ThemeButtonColourRef;
  /** Which buttons this setting controls, named by place (not by their text, which the owner can change). */
  hint?: string;
}

// ─── Section (grouped block of fields) ──────────────────────────────────────

export interface ThemeSectionDefinition {
  id: string;
  type: string;
  label: string;
  /** One-line plain-English description under the section heading */
  hint?: string;
  /** Legacy alias for hint */
  description?: string;
  /**
   * Whether the editor shows the "Section colours" group for this section.
   * Defaults to true for visual sections and false for non-visual/word-only/overlay types.
   */
  supportsSectionColours?: boolean;
  /** Left-sidebar tree group. Defaults to "page" ("header"/"footer" inferred if id matches). */
  zone?: EditorZone;
  /** Which page switcher tabs include this section. Defaults to ["home"]. */
  pages?: EditorPageType[];
  /** Inline "?" help content */
  helpTip?: SectionHelpTip;
  fields: ThemeFieldDefinition[];
  /** If true, the admin editor shows an Enable/Disable toggle. Defaults to true. */
  supportsToggle?: boolean;
  /** When true, show all visible fields in the main panel instead of folding extras into "More options". */
  showAllFields?: boolean;
  /** Default enabled state when no stored value exists. Defaults to true. */
  defaultEnabled?: boolean;
  /** Whether the owner can move this part up or down in the list. Defaults to true for body parts. */
  reorderable?: boolean;
  /** Override the preview page query parameter when this part is open (e.g., "project"). */
  previewPage?: string;
}

// ─── Full theme definition ──────────────────────────────────────────────────

export interface ThemeColorPreset {
  name: string;
  background: string;
  text: string;
  accent: string;
  surface?: string;
  accentText?: string;
  /** Grey secondary text. A preset without it clears any saved muted colour. */
  muted?: string;
  /** Strip band colour. A preset without it clears any saved band colour. */
  motion_stripBg?: string;
  /** Strip band text colour. A preset without it clears any saved strip text colour. */
  motion_stripText?: string;
  /** Line colour. A preset without it clears any saved line colour. */
  border?: string;
  /** Stall themes: exact colours for small parts (price, sold tag, buttons) while this preset is in use. */
  details?: Record<string, string>;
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

/** The colours one colour mode swaps in. */
export interface ThemePalette {
  background: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  border: string;
}

export interface ThemeDefinition {
  code: string;
  name: string;
  version: number;
  description?: string;
  thumbnail?: string;
  minPlan?: string;
  /** Optional one-off theme price in pence for lower tiers (e.g. 299 for £2.99 on Stall Basic). */
  pricePence?: number;
  /** Plans that include this theme for free (e.g. ["stall-plus", "stall-pro"]). */
  freeOnPlans?: readonly string[];
  supportsReviews?: boolean;
  /** Device-only wishlist: hearts on product cards and pages, header count, /wishlist page. */
  supportsWishlist?: boolean;
  /** Canonical sample payload for stall themes (used by demo content seeding). */
  stallSample?: Record<string, unknown>;
  /** "editorial" = sentence-case serif headings, left-aligned cards (see components/themes/shared/editorial.css) */
  typography?: "display" | "editorial";
  productPage?: Partial<ProductPageConfig>;
  cartDrawer?: Partial<CartDrawerConfig>;
  editableTokens?: ThemeTokenDefinition[];
  /** A second palette the owner can switch to with the `colorMode` token. The token colours are Light. */
  colorModes?: { dark: ThemePalette };
  /** What the main and second button look like on Auto, and which buttons each controls. Defaults in lib/themes/buttonColours.ts. */
  buttonLooks?: { main?: ThemeButtonLook; second?: ThemeButtonLook };
  editableSections: ThemeSectionDefinition[];
  uiStrings?: Partial<UIStrings>;
  brandingSpec?: ThemeBrandingDefinition;
  /**
   * Labels of sample links that open the store's own page ("Delivery", "Contacts", ...).
   * When the theme is applied, each missing page is created with editable starter text
   * (lib/themes/starterPages.ts). Labels must have starter text there.
   */
  starterPages?: readonly string[];
  /**
   * A website theme (no shop). The frame renders no cart drawer, search panel or store menu for it,
   * even in the editor preview, so nothing shop-related is reachable by keyboard or screen reader.
   */
  websiteOnly?: boolean;
  /**
   * A Stall theme (third lane, micro-shop). Visible only to Stall owners and admins;
   * Store and Website owners never see stall themes.
   */
  stallOnly?: boolean;
  /**
   * When true, the theme renders its own announcement bar using the `announcement_bar` section
   * data, so ThemeFrame skips the generic accent-colored AnnouncementBarSection.
   */
  ownsAnnouncementBar?: boolean;
  /** A preview-only base theme: left out of every theme list, and unknown in production. */
  draft?: boolean;
  /**
   * The pages a website theme lists in the editor's page tabs, in order. A website has no Product or
   * Cart page, so the tabs show these instead; each section lists the pages it appears on in `pages`.
   */
  editorPages?: readonly { key: EditorPageType; label: string }[];
  /**
   * Create the starter pages that have live wording published instead of as drafts, so a fresh
   * store's menu matches the demo. Only for themes whose pages carry honest text on their own.
   */
  publishStarterPages?: boolean;
  /**
   * Built-in browser-tab icon for a custom single-client theme (never set on shared themes).
   * Used only when the owner has not saved a browser icon, store logo, or theme header logo.
   * `apple` should be a 180x180 PNG because iOS does not reliably render SVG touch icons.
   */
  builtInBrowserIcon?: {
    icon: string;
    apple?: string;
  };
}

// ─── Persisted config shape (stored in store_theme_configs.theme_settings) ──

export interface ThemeConfigData {
  themeCode: string;
  version: number;
  tokens: Record<string, unknown>;
  sections: Record<string, ThemeSectionConfigData>;
  sectionOrder?: string[];
}

export interface SectionStyle {
  backgroundColor?: string;
  textColor?: string;
}

export interface ThemeSectionConfigData {
  enabled?: boolean;
  sectionStyle?: SectionStyle;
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
  sectionStyle?: SectionStyle;
  [fieldKey: string]: unknown;
}
