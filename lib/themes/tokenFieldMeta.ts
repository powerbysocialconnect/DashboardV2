import type { ThemeFieldOption } from "./types";
import { HEX_COLOR_RE, isValidCssColor } from "./validateThemeConfig";

export const BUTTON_STYLE_OPTIONS: ThemeFieldOption[] = [
  { value: "solid", label: "Solid" },
  { value: "outline", label: "Outline" },
  { value: "pill", label: "Pill" },
];

export const THEME_FONT_OPTIONS: ThemeFieldOption[] = [
  { value: "Inter", label: "Inter (Sans)" },
  { value: "Arimo", label: "Arimo (Sans)" },
  { value: "Barlow", label: "Barlow (Sans)" },
  { value: "DM Sans", label: "DM Sans (Sans)" },
  { value: "Plus Jakarta Sans", label: "Plus Jakarta Sans (Sans)" },
  { value: "Montserrat", label: "Montserrat (Sans)" },
  { value: "Lato", label: "Lato (Sans)" },
  { value: "Work Sans", label: "Work Sans (Sans)" },
  { value: "Manrope", label: "Manrope (Sans)" },
  { value: "Outfit", label: "Outfit (Sans)" },
  { value: "Cormorant Garamond", label: "Cormorant Garamond (Serif)" },
  { value: "Gelasio", label: "Gelasio (Serif)" },
  { value: "Libre Bodoni", label: "Libre Bodoni (Serif)" },
  { value: "Source Serif 4", label: "Source Serif 4 (Serif)" },
  { value: "Playfair Display", label: "Playfair Display (Serif)" },
  { value: "Lora", label: "Lora (Serif)" },
  { value: "Merriweather", label: "Merriweather (Serif)" },
  { value: "EB Garamond", label: "EB Garamond (Serif)" },
  { value: "Crimson Pro", label: "Crimson Pro (Serif)" },
  { value: "system-ui", label: "System Default" },
];

/**
 * Returns curated font options, always preserving the theme's default or
 * currently saved font even if it is not in the static preset list.
 */
export function getFontOptionsForValue(
  currentValue?: unknown,
  defaultValue?: unknown
): ThemeFieldOption[] {
  const extras: ThemeFieldOption[] = [];
  const known = new Set(THEME_FONT_OPTIONS.map((o) => o.value));

  for (const candidate of [currentValue, defaultValue]) {
    if (typeof candidate !== "string") continue;
    const trimmed = candidate.trim();
    if (!trimmed || known.has(trimmed)) continue;
    known.add(trimmed);
    extras.push({ value: trimmed, label: trimmed });
  }

  return extras.length > 0 ? [...extras, ...THEME_FONT_OPTIONS] : THEME_FONT_OPTIONS;
}

function normalizeSixDigitHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return null;
  const raw = trimmed.slice(1);
  if (raw.length === 3) {
    return `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`.toLowerCase();
  }
  if (raw.length === 6) {
    return `#${raw}`.toLowerCase();
  }
  if (raw.length === 8) {
    return `#${raw.slice(0, 6)}`.toLowerCase();
  }
  return null;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbTupleToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function blendHex(baseHex: string, overlayHex: string, ratio: number): string {
  const [br, bg, bb] = hexToRgbTuple(baseHex);
  const [or, og, ob] = hexToRgbTuple(overlayHex);
  const t = Math.max(0, Math.min(1, ratio));
  return rgbTupleToHex(
    br * (1 - t) + or * t,
    bg * (1 - t) + og * t,
    bb * (1 - t) + ob * t
  );
}

const CSS_VAR_TO_TOKEN_KEY: Record<string, string> = {
  "--pc-bg": "background",
  "--pc-surface": "surface",
  "--pc-text": "text",
  "--pc-muted": "muted",
  "--pc-accent": "accent",
  "--pc-accent-text": "accentText",
};

const VAR_AUTO_LABELS: Record<string, string> = {
  accent: "Auto (accent colour)",
  text: "Auto (text colour)",
  background: "Auto (background colour)",
  accentText: "Auto (text on accent colour)",
};

export interface TokenColorDisplay {
  /** Valid 6-digit #rrggbb hex suitable for <input type="color"> */
  swatchHex: string;
  /** True when the stored value is a dynamic CSS formula like color-mix(...) */
  isAutoCss: boolean;
  /** Human-readable label shown when isAutoCss is true */
  autoLabel: string;
  /** True when the token's defaultValue is a dynamic CSS formula we can reset back to */
  canResetToAuto: boolean;
}

/**
 * Resolves a color token value (including CSS color-mix formulas) into a
 * display-ready 6-digit swatch hex and auto-mode metadata for the Theme Editor.
 */
export function resolveTokenColorDisplay(
  value: unknown,
  defaultValue: unknown,
  contextValues: Record<string, unknown> = {}
): TokenColorDisplay {
  const defStr = typeof defaultValue === "string" ? defaultValue.trim() : "";
  const rawStr = typeof value === "string" ? value.trim() : "";
  // An empty value renders the default, so an automatic default is shown as automatic.
  const str = rawStr || (defStr && !normalizeSixDigitHex(defStr) ? defStr : "");

  const bgHex =
    normalizeSixDigitHex(contextValues.background) ??
    normalizeSixDigitHex(contextValues.backgroundColor) ??
    "#ffffff";
  const textHex =
    normalizeSixDigitHex(contextValues.text) ??
    normalizeSixDigitHex(contextValues.primaryColor) ??
    "#111111";

  const canResetToAuto = Boolean(
    defStr && !normalizeSixDigitHex(defStr) && isValidCssColor(defStr)
  );

  const directHex = normalizeSixDigitHex(str);
  if (directHex) {
    return {
      swatchHex: directHex,
      isAutoCss: false,
      autoLabel: "",
      canResetToAuto,
    };
  }

  // Handle color-mix(in srgb, var(--pc-text) 10%, transparent)
  const mixMatch = str.match(
    /^color-mix\(\s*in\s+srgb\s*,\s*var\((--pc-[a-z0-9-]+)\)\s+(\d+(?:\.\d+)?)%\s*,\s*transparent\s*\)$/i
  );
  if (mixMatch) {
    const varName = mixMatch[1].toLowerCase();
    const pct = Number(mixMatch[2]);
    const tokenKey = CSS_VAR_TO_TOKEN_KEY[varName];
    const sourceHex =
      (tokenKey ? normalizeSixDigitHex(contextValues[tokenKey]) : null) ??
      (varName === "--pc-text" ? textHex : bgHex);
    const swatchHex = blendHex(bgHex, sourceHex, pct / 100);
    const autoLabel =
      varName === "--pc-text"
        ? "Auto (from text colour)"
        : "Auto (from theme palette)";
    return {
      swatchHex,
      isAutoCss: true,
      autoLabel,
      canResetToAuto,
    };
  }

  // Handle direct var(--pc-...)
  const varMatch = str.match(/^var\((--pc-[a-z0-9-]+)\)$/i);
  if (varMatch) {
    const tokenKey = CSS_VAR_TO_TOKEN_KEY[varMatch[1].toLowerCase()];
    const resolved =
      (tokenKey ? normalizeSixDigitHex(contextValues[tokenKey]) : null) ?? textHex;
    return {
      swatchHex: resolved,
      isAutoCss: true,
      autoLabel: VAR_AUTO_LABELS[tokenKey ?? ""] ?? "Auto (from theme palette)",
      canResetToAuto,
    };
  }

  // Fallback for other valid CSS color functions or empty values
  const fallbackHex = blendHex(bgHex, textHex, 0.12);
  if (str && isValidCssColor(str)) {
    return {
      swatchHex: fallbackHex,
      isAutoCss: true,
      autoLabel: "Auto (from theme palette)",
      canResetToAuto,
    };
  }

  // Empty with no default: the part uses the theme colour, so show that instead of a black swatch.
  // A plain hex default is shown by the last return below, so it is not treated as "no default".
  if (!str && !normalizeSixDigitHex(defStr)) {
    return {
      swatchHex: normalizeSixDigitHex(contextValues.accent) ?? textHex,
      isAutoCss: true,
      autoLabel: "Empty: theme colour is used",
      canResetToAuto,
    };
  }

  return {
    swatchHex: normalizeSixDigitHex(defStr) ?? "#000000",
    isAutoCss: false,
    autoLabel: "",
    canResetToAuto,
  };
}
