/**
 * Per-section background and text colours.
 *
 * Stored on each section as `section.sectionStyle = { backgroundColor?, textColor? }`.
 * (Uses `sectionStyle` rather than `style` because header/footer sections already
 * use a string `style` field such as "full" or "minimal".)
 * Both fields are empty by default ("Use theme colours"), so existing websites
 * and stores render pixel-identically until an owner picks a custom colour.
 *
 * Legacy colour fields on announcement_bar, newsletter, and theme-specific
 * sections (e.g. rosethimble footer, beauty-klub division/footer, page cta_banner)
 * remain readable so existing saved stores keep working with zero duplicate
 * controls in the editor.
 */
import type { CSSProperties } from "react";
import { contrastRatio, parseHex } from "./buttonColours";
import type {
  SectionStyle,
  ThemeDefinition,
  ThemeFieldDefinition,
  ThemeSectionDefinition,
} from "./types";

export const SECTION_COLOUR_HEX_RE = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;

export const SECTION_COLOUR_GROUP_LABEL = "Section colours";
export const SECTION_COLOUR_MIN_CONTRAST = 4.5;
export const SECTION_COLOUR_LOW_CONTRAST_WARNING =
  "Low contrast: text may be hard to read (below WCAG AA 4.5:1).";

export function isSectionHexColour(value: unknown): value is string {
  return typeof value === "string" && SECTION_COLOUR_HEX_RE.test(value.trim());
}

/**
 * Returns a clean SectionStyle containing only valid hex values,
 * or undefined when both backgroundColor and textColor are empty/unset.
 */
export function cleanSectionStyle(raw: unknown): SectionStyle | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: SectionStyle = {};
  if (typeof r.backgroundColor === "string") {
    const bg = r.backgroundColor.trim();
    if (bg && isSectionHexColour(bg)) out.backgroundColor = bg;
  }
  if (typeof r.textColor === "string") {
    const fg = r.textColor.trim();
    if (fg && isSectionHexColour(fg)) out.textColor = fg;
  }
  return out.backgroundColor || out.textColor ? out : undefined;
}

/**
 * Strictly validates `section.style` in `validateThemeConfig`.
 * Empty strings are treated as unset ("Use theme colours").
 * Non-empty values must be valid hex (#RGB, #RRGGBB, or #RRGGBBAA).
 */
export function validateSectionStyle(
  raw: unknown,
  pathPrefix: string,
  errors: { path: string; message: string }[]
): SectionStyle | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    errors.push({ path: pathPrefix, message: "Section style must be an object" });
    return undefined;
  }
  const r = raw as Record<string, unknown>;
  const out: SectionStyle = {};

  for (const key of Object.keys(r)) {
    if (key !== "backgroundColor" && key !== "textColor") {
      errors.push({
        path: `${pathPrefix}.${key}`,
        message: `Unknown style property "${key}"`,
      });
      continue;
    }
    const val = r[key];
    if (val === undefined || val === null || val === "") continue;
    if (typeof val !== "string") {
      errors.push({
        path: `${pathPrefix}.${key}`,
        message: `"${key === "backgroundColor" ? "Background colour" : "Text colour"}" must be a hex colour string`,
      });
      continue;
    }
    const trimmed = val.trim();
    if (!trimmed) continue;
    if (!isSectionHexColour(trimmed)) {
      errors.push({
        path: `${pathPrefix}.${key}`,
        message: `"${key === "backgroundColor" ? "Background colour" : "Text colour"}" must be a valid hex colour (e.g. #FFFFFF)`,
      });
      continue;
    }
    out[key] = trimmed;
  }

  return out.backgroundColor || out.textColor ? out : undefined;
}

/**
 * Identifies legacy flat section-level colour keys on sections that shipped
 * with their own background/text fields before per-section colours existed.
 * Note: hero's `textColor` (e.g. Beauty Klub wordmark colour) is NOT treated as
 * a general section text colour unless the section also has a background field.
 */
export function legacySectionColourKeys(
  section: Pick<ThemeSectionDefinition, "id" | "type" | "fields">
): { bgKey?: string; textKey?: string } {
  const keys = new Set(section.fields.map((f) => f.key));
  const bgKey = keys.has("backgroundColor")
    ? "backgroundColor"
    : keys.has("bgColor")
      ? "bgColor"
      : undefined;

  const isKnownSectionPair =
    section.type === "announcement_bar" ||
    section.type === "newsletter" ||
    Boolean(bgKey);

  const textKey = isKnownSectionPair && keys.has("textColor") ? "textColor" : undefined;
  return { bgKey, textKey };
}

/**
 * Reads a section's active colour overrides (`section.style`), with optional
 * fallback to legacy flat keys (`backgroundColor` / `bgColor` / `cta_background_color`
 * and `textColor`) when `includeLegacy` is true.
 */
export function readSectionColours(
  section: Record<string, unknown> | undefined | null,
  opts?: { includeLegacy?: boolean; bgKey?: string; textKey?: string }
): SectionStyle {
  if (!section || typeof section !== "object") return {};
  const styleObj =
    cleanSectionStyle(section.sectionStyle) ??
    (section.style && typeof section.style === "object" && !Array.isArray(section.style)
      ? cleanSectionStyle(section.style)
      : undefined);
  let backgroundColor = styleObj?.backgroundColor;
  let textColor = styleObj?.textColor;

  if (opts?.includeLegacy) {
    const bgKey = opts.bgKey;
    const textKey = opts.textKey;
    if (!backgroundColor && bgKey && isSectionHexColour(section[bgKey])) {
      backgroundColor = String(section[bgKey]).trim();
    }
    if (!textColor && textKey && isSectionHexColour(section[textKey])) {
      textColor = String(section[textKey]).trim();
    }
  }

  const out: SectionStyle = {};
  if (backgroundColor) out.backgroundColor = backgroundColor;
  if (textColor) out.textColor = textColor;
  return out;
}

/**
 * Builds the CSS custom property map (`--section-bg`, `--section-fg`) for a
 * section's outer element. Returns an empty object when nothing is set.
 */
export function sectionColourVars(style: SectionStyle | undefined | null): Record<string, string> {
  if (!style) return {};
  const vars: Record<string, string> = {};
  if (style.backgroundColor && isSectionHexColour(style.backgroundColor)) {
    vars["--section-bg"] = style.backgroundColor.trim();
  }
  if (style.textColor && isSectionHexColour(style.textColor)) {
    vars["--section-fg"] = style.textColor.trim();
  }
  return vars;
}

export function sectionColourInlineStyle(
  section: Record<string, unknown> | undefined | null
): { style?: CSSProperties; hasBg: boolean; hasFg: boolean; vars: Record<string, string> } {
  const colours = readSectionColours(section);
  const vars = sectionColourVars(colours);
  const hasBg = Boolean(vars["--section-bg"]);
  const hasFg = Boolean(vars["--section-fg"]);
  if (!hasBg && !hasFg) {
    return { style: undefined, hasBg: false, hasFg: false, vars: {} };
  }
  return {
    style: vars as CSSProperties,
    hasBg,
    hasFg,
    vars,
  };
}

/**
 * Evaluates WCAG AA (4.5:1) contrast between the section's effective background
 * and text colours. Only flags low contrast when at least one colour is custom
 * and both effective colours resolve to hex.
 */
export function sectionContrastStatus(opts: {
  backgroundColor?: string;
  textColor?: string;
  fallbackBg?: string;
  fallbackFg?: string;
}): { ratio: number | null; lowContrast: boolean } {
  const customBg = isSectionHexColour(opts.backgroundColor) ? opts.backgroundColor.trim() : undefined;
  const customFg = isSectionHexColour(opts.textColor) ? opts.textColor.trim() : undefined;
  if (!customBg && !customFg) return { ratio: null, lowContrast: false };

  const effectiveBg = customBg ?? (isSectionHexColour(opts.fallbackBg) ? opts.fallbackBg.trim() : undefined);
  const effectiveFg = customFg ?? (isSectionHexColour(opts.fallbackFg) ? opts.fallbackFg.trim() : undefined);
  if (!effectiveBg || !effectiveFg) return { ratio: null, lowContrast: false };

  const ratio = contrastRatio(effectiveBg, effectiveFg);
  if (ratio === null) return { ratio: null, lowContrast: false };
  return {
    ratio,
    lowContrast: ratio < SECTION_COLOUR_MIN_CONTRAST,
  };
}

/** Normalizes any valid hex (including #RGB) to 6-digit hex for `<input type="color">`. */
export function toSwatchHex(value: unknown, fallback: string): string {
  const rgb = parseHex(value);
  if (!rgb) return fallback;
  return `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Section types that hold settings or wording for overlays, product-page widgets,
 * cards, or sub-page chrome rather than a standalone section rendered through
 * `SectionColourScope`. The editor hides "Section colours" for these so owners
 * never see a control that has no visual effect.
 */
export const UNSCOPED_SECTION_TYPES = new Set<string>([
  "product_page",
  "size_guide",
  "product_specs",
  "cart_words",
  "search_overlay",
  "product_cards",
  "collection_page",
  "journal_page",
  "story_page",
  "contact_words",
  "bk_utility_bar",
  "bk_category_nav",
  "bk_product_card",
  "bk_breadcrumb",
  "bk_product_main",
  "bk_product_accordions",
  "bk_sticky_buy_bar",
  "bk_pairings",
  "bk_cart_drawer",
]);

/**
 * Returns true when the given theme section definition renders through a
 * `SectionColourScope` wrapper and should show the "Section colours" editor group.
 */
export function supportsSectionColours(
  sectionDef?: { type?: string; supportsSectionColours?: boolean } | null
): boolean {
  if (!sectionDef) return false;
  if (typeof sectionDef.supportsSectionColours === "boolean") {
    return sectionDef.supportsSectionColours;
  }
  if (!sectionDef.type) return true;
  return !UNSCOPED_SECTION_TYPES.has(sectionDef.type);
}

/**
 * Marks legacy section-level colour fields (`backgroundColor`, `bgColor`, `textColor`)
 * with `isSectionColourField: true` so the editor renders them once inside the
 * shared "Section colours" group with no duplicate controls, while keeping the
 * legacy keys valid in stored configs.
 *
 * Run once per theme in the generated registry (alongside `withButtonColours`).
 */
export function withSectionColours(theme: ThemeDefinition): ThemeDefinition {
  if (!theme) return theme;
  return {
    ...theme,
    editableSections: theme.editableSections.map((section) => {
      const { bgKey, textKey } = legacySectionColourKeys(section);
      if (!bgKey && !textKey) return section;
      const markedFields: ThemeFieldDefinition[] = section.fields.map((field) =>
        field.key === bgKey || field.key === textKey
          ? { ...field, isSectionColourField: true }
          : field
      );
      return { ...section, fields: markedFields };
    }),
  };
}
