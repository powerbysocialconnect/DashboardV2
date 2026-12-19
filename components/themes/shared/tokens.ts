import type React from "react";
import type { ThemeDefinition } from "@/lib/themes/types";
import { isValidCssColor } from "@/lib/themes/validateThemeConfig";
import { BUTTON_TOKEN_KEYS, ownerButtonColour, siteButtonVars, themeHasSecondButtons, type ButtonTokenKey } from "@/lib/themes/buttonColours";
import type { ThemeSettings } from "@/types/database";

export const PC_TOKEN_KEYS = [
  "background",
  "surface",
  "text",
  "muted",
  "accent",
  "accentText",
  "border",
  "headingFont",
  "bodyFont",
  "labelFont",
  "radius",
  "buttonStyle",
] as const;

export type PcTokenKey = (typeof PC_TOKEN_KEYS)[number];

export interface ResolvedTokens {
  background: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  border: string;
  headingFont: string;
  bodyFont: string;
  /** Small labels, prices and sizes. Only themes that declare it set it. */
  labelFont?: string;
  radius: number;
  buttonStyle: "solid" | "outline" | "pill";
  /** Set only for themes with a Dark palette: which one the owner picked. */
  colorMode?: "light" | "dark";
  /** Site-wide button colours the owner set. Missing or empty = the theme's own look. */
  buttons?: Partial<Record<ButtonTokenKey, string>>;
  /** Strip band behind the service strip. Unset means the section's own default. */
  motion_stripBg?: string;
  /** Strip band text. Unset means the text inherits the body text colour. */
  motion_stripText?: string;
}

export const CORE_DEFAULT_TOKENS: ResolvedTokens = {
  background: "#FFFFFF",
  surface: "#FFFFFF",
  text: "#000000",
  muted: "#9CA3AF",
  accent: "#000000",
  accentText: "#FFFFFF",
  border: "color-mix(in srgb, var(--pc-text) 5%, transparent)",
  headingFont: "Inter",
  bodyFont: "Inter",
  radius: 0,
  buttonStyle: "solid",
};

function sanitizeColor(value: unknown, fallback: string): string {
  if (isValidCssColor(value)) return value.trim();
  return fallback;
}

function coerceRadius(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return fallback;
}

function coerceButtonStyle(
  value: unknown,
  fallback: ResolvedTokens["buttonStyle"]
): ResolvedTokens["buttonStyle"] {
  if (value === "solid" || value === "outline" || value === "pill") {
    return value;
  }
  return fallback;
}

function coerceFont(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }
  return fallback;
}

export function getThemeTokenDefaults(themeDef?: ThemeDefinition): ResolvedTokens {
  const fromSchema: Record<string, unknown> = {};
  for (const token of themeDef?.editableTokens ?? []) {
    if (token.defaultValue !== undefined) {
      fromSchema[token.key] = token.defaultValue;
    }
  }

  return {
    background: sanitizeColor(
      fromSchema.background ?? fromSchema.backgroundColor,
      CORE_DEFAULT_TOKENS.background
    ),
    surface: sanitizeColor(fromSchema.surface, CORE_DEFAULT_TOKENS.surface),
    text: sanitizeColor(
      fromSchema.text ?? fromSchema.primaryColor,
      CORE_DEFAULT_TOKENS.text
    ),
    muted: sanitizeColor(fromSchema.muted, CORE_DEFAULT_TOKENS.muted),
    accent: sanitizeColor(
      fromSchema.accent ?? fromSchema.accentColor,
      CORE_DEFAULT_TOKENS.accent
    ),
    accentText: sanitizeColor(fromSchema.accentText, CORE_DEFAULT_TOKENS.accentText),
    border: sanitizeColor(fromSchema.border, CORE_DEFAULT_TOKENS.border),
    headingFont: coerceFont(fromSchema.headingFont, CORE_DEFAULT_TOKENS.headingFont),
    bodyFont: coerceFont(fromSchema.bodyFont, CORE_DEFAULT_TOKENS.bodyFont),
    ...(typeof fromSchema.labelFont === "string" && fromSchema.labelFont.trim()
      ? { labelFont: fromSchema.labelFont.trim() }
      : {}),
    radius: coerceRadius(fromSchema.radius, 16),
    buttonStyle: coerceButtonStyle(fromSchema.buttonStyle, CORE_DEFAULT_TOKENS.buttonStyle),
    ...(optionalColor(fromSchema.motion_stripBg) ? { motion_stripBg: optionalColor(fromSchema.motion_stripBg) } : {}),
    ...(optionalColor(fromSchema.motion_stripText) ? { motion_stripText: optionalColor(fromSchema.motion_stripText) } : {}),
  };
}

/** A valid colour, or undefined so the caller can fall back. */
function optionalColor(value: unknown): string | undefined {
  return isValidCssColor(value) ? value.trim() : undefined;
}

/**
 * Resolves global tokens from a stored/merged settings object and optional theme schema.
 * Supports legacy v2 keys (`primaryColor -> text`, `accentColor -> accent`,
 * `backgroundColor -> background`) when the new `--pc-*` keys are absent.
 */
export function resolveTokens(
  settings?: Record<string, unknown> | Partial<ThemeSettings> | null,
  themeDef?: ThemeDefinition
): ResolvedTokens {
  const defaults = getThemeTokenDefaults(themeDef);
  const raw = (settings ?? {}) as Record<string, unknown>;
  const resolved = resolveLightTokens(raw, defaults, themeDef);
  const dark = themeDef?.colorModes?.dark;
  if (!dark) return resolved;
  const fallbackMode = themeDef?.editableTokens?.find((t) => t.key === "colorMode")?.defaultValue;
  const mode = (raw.colorMode ?? fallbackMode) === "dark" ? "dark" : "light";
  if (mode === "light") return { ...resolved, colorMode: mode };
  // Page colours always come from the Dark palette, so a light background saved by the owner
  // can never sit under Dark text. An accent the owner really changed is kept in both modes.
  const ownAccent =
    resolved.accent.toLowerCase() !== defaults.accent.toLowerCase() ||
    resolved.accentText.toLowerCase() !== defaults.accentText.toLowerCase();
  return {
    ...resolved,
    colorMode: mode,
    background: dark.background,
    surface: dark.surface,
    text: dark.text,
    muted: dark.muted,
    border: dark.border,
    ...(ownAccent ? {} : { accent: dark.accent, accentText: dark.accentText }),
  };
}

function resolveLightTokens(raw: Record<string, unknown>, defaults: ResolvedTokens, themeDef?: ThemeDefinition): ResolvedTokens {
  return {
    background: sanitizeColor(raw.background ?? raw.backgroundColor, defaults.background),
    surface: sanitizeColor(raw.surface, defaults.surface),
    text: sanitizeColor(raw.text ?? raw.primaryColor, defaults.text),
    muted: sanitizeColor(raw.muted, defaults.muted),
    accent: sanitizeColor(raw.accent ?? raw.accentColor, defaults.accent),
    accentText: sanitizeColor(raw.accentText, defaults.accentText),
    border: sanitizeColor(raw.border, defaults.border),
    headingFont: coerceFont(raw.headingFont, defaults.headingFont),
    bodyFont: coerceFont(raw.bodyFont, defaults.bodyFont),
    ...(coerceFont(raw.labelFont, labelDefault(themeDef)) ? { labelFont: coerceFont(raw.labelFont, labelDefault(themeDef)) } : {}),
    radius: coerceRadius(raw.radius, themeDef ? defaults.radius : CORE_DEFAULT_TOKENS.radius),
    buttonStyle: coerceButtonStyle(raw.buttonStyle, defaults.buttonStyle),
    buttons: resolveButtonColours(raw, themeDef),
    ...(optionalColor(raw.motion_stripBg) ?? defaults.motion_stripBg
      ? { motion_stripBg: optionalColor(raw.motion_stripBg) ?? defaults.motion_stripBg }
      : {}),
    ...(optionalColor(raw.motion_stripText) ?? defaults.motion_stripText
      ? { motion_stripText: optionalColor(raw.motion_stripText) ?? defaults.motion_stripText }
      : {}),
  };
}

function labelDefault(themeDef?: ThemeDefinition): string {
  return coerceFont(themeDef?.editableTokens?.find((t) => t.key === "labelFont")?.defaultValue, "");
}

/** Only colours the owner really chose (valid, and not the "Auto" value) are kept. */
function resolveButtonColours(raw: Record<string, unknown>, themeDef?: ThemeDefinition): ResolvedTokens["buttons"] {
  const out: Partial<Record<ButtonTokenKey, string>> = {};
  // A theme with no second-style buttons hides the Second button fields, so a value saved earlier
  // must not apply (it stays saved, and applies again if a theme with second buttons is used).
  const noSecond = Boolean(themeDef) && !themeHasSecondButtons(themeDef?.buttonLooks);
  for (const key of BUTTON_TOKEN_KEYS) {
    if (noSecond && key.startsWith("button2")) continue;
    const v = ownerButtonColour(raw[key], key);
    if (v && isValidCssColor(v)) out[key] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Quotes a single font family name so names like "Source Serif 4" are valid CSS. */
function cssFontFamily(font: string): string {
  const trimmed = font.trim();
  if (!trimmed || trimmed.includes(",") || /^["']/.test(trimmed)) return trimmed;
  return `"${trimmed.replace(/"/g, "")}"`;
}

export function tokenStyle(tokens: ResolvedTokens): React.CSSProperties {
  return {
    "--pc-bg": tokens.background,
    "--pc-surface": tokens.surface,
    "--pc-text": tokens.text,
    "--pc-muted": tokens.muted,
    "--pc-accent": tokens.accent,
    "--pc-accent-text": tokens.accentText,
    ...(tokens.motion_stripBg ? { "--pc-strip-bg": tokens.motion_stripBg } : {}),
    ...(tokens.motion_stripText ? { "--pc-strip-text": tokens.motion_stripText } : {}),
    "--pc-border": tokens.border,
    "--pc-font-heading": cssFontFamily(tokens.headingFont),
    "--pc-font-body": cssFontFamily(tokens.bodyFont),
    ...(tokens.labelFont ? { "--pc-font-label": cssFontFamily(tokens.labelFont) } : {}),
    "--pc-radius": `${tokens.radius}px`,
    // Lets native controls and CSS light-dark() follow the owner's choice.
    ...(tokens.colorMode ? { colorScheme: tokens.colorMode } : {}),
    ...siteButtonVars(tokens.buttons ?? {}),
  } as React.CSSProperties;
}

/**
 * Shared reverse bridge from schema tokens to legacy `ThemeSettings` fields.
 * Used by `getStoreConfig` so both sides never disagree.
 */
export function mapTokensToLegacyThemeSettings(
  tokens: Record<string, unknown>
): Partial<ThemeSettings> {
  return {
    primaryColor:
      (tokens.primaryColor as string) ||
      (tokens.text as string) ||
      (tokens.accent as string),
    accentColor:
      (tokens.accentColor as string) ||
      (tokens.accent as string),
    backgroundColor:
      (tokens.backgroundColor as string) ||
      (tokens.background as string),
    headingFont: tokens.headingFont as string,
    bodyFont: tokens.bodyFont as string,
    ...(tokens.labelFont !== undefined ? { labelFont: tokens.labelFont } : {}),
    ...(tokens.background !== undefined ? { background: tokens.background } : {}),
    ...(tokens.surface !== undefined ? { surface: tokens.surface } : {}),
    ...(tokens.text !== undefined ? { text: tokens.text } : {}),
    ...(tokens.muted !== undefined ? { muted: tokens.muted } : {}),
    ...(tokens.accent !== undefined ? { accent: tokens.accent } : {}),
    ...(tokens.accentText !== undefined ? { accentText: tokens.accentText } : {}),
    ...(tokens.border !== undefined ? { border: tokens.border } : {}),
    ...(tokens.radius !== undefined ? { radius: tokens.radius } : {}),
    ...(tokens.colorMode !== undefined ? { colorMode: tokens.colorMode } : {}),
    ...(tokens.buttonStyle !== undefined ? { buttonStyle: tokens.buttonStyle } : {}),
    // Site-wide button colours travel with the other theme settings.
    ...Object.fromEntries(BUTTON_TOKEN_KEYS.filter((k) => tokens[k] !== undefined).map((k) => [k, tokens[k]])),
  } as Partial<ThemeSettings>;
}

const SYSTEM_FONTS = new Set([
  "system-ui",
  "sans-serif",
  "serif",
  "monospace",
  "arial",
  "helvetica",
  "georgia",
  "times new roman",
  "inherit",
]);

function normalizeFontFamily(font: string): string {
  return font.replace(/["']/g, "").split(",")[0].trim();
}

const FONTSHARE_FONTS = new Set(["general sans", "cabinet grotesk"]);

export function buildGoogleFontsUrl(headingFont: string, bodyFont: string, labelFont?: string): string | null {
  const families = Array.from(
    new Set(
      [headingFont, bodyFont, labelFont ?? ""]
        .map(normalizeFontFamily)
        .filter((f) => f.length > 0 && !SYSTEM_FONTS.has(f.toLowerCase()) && !FONTSHARE_FONTS.has(f.toLowerCase()))
    )
  );
  if (families.length === 0) return null;
  const query = families
    .map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:ital,wght@0,400;0,500;0,600;0,700;1,400`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

export function buildFontshareUrl(headingFont: string, bodyFont: string, labelFont?: string): string | null {
  const families = Array.from(
    new Set(
      [headingFont, bodyFont, labelFont ?? ""]
        .map(normalizeFontFamily)
        .filter((f) => FONTSHARE_FONTS.has(f.toLowerCase()))
    )
  );
  if (families.length === 0) return null;
  const query = families
    .map((f) => `f[]=${encodeURIComponent(f.toLowerCase().replace(/\s+/g, "-"))}@400,500,600,700`)
    .join("&");
  return `https://api.fontshare.com/v2/css?${query}&display=swap`;
}
