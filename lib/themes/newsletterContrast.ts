/**
 * Colour rules for the newsletter sign-up section.
 *
 * The store's own colours are kept whenever they pass. Only a failing colour is replaced:
 * - Button against the band: below 1.5:1 the button is replaced by black or white.
 * - Button label against the button: at least 4.5:1, otherwise replaced by black or white.
 * - Text against the band: at least 4.5:1, otherwise replaced by black or white.
 *
 * All inputs are resolved hex colours. The caller reads the band, text, accent and accent text
 * from the store's resolved tokens (which include the owner's colours and dark mode), so a
 * CSS variable never reaches this module.
 */

export const BUTTON_BAND_MIN_CONTRAST = 1.5;
export const LABEL_MIN_CONTRAST = 4.5;
export const TEXT_MIN_CONTRAST = 4.5;

const BLACK = "#000000";
const WHITE = "#FFFFFF";

export function parseHex(value: string): [number, number, number] | null {
  const raw = value.trim();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(raw);
  if (short) return [short[1], short[2], short[3]].map((c) => parseInt(c + c, 16)) as [number, number, number];
  const full = /^#([0-9a-f]{6})$/i.exec(raw);
  if (!full) return null;
  const n = parseInt(full[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours, or null if either is not a hex colour. */
export function contrastRatio(a: string, b: string): number | null {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  if (la === null || lb === null) return null;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Black or white, whichever contrasts more with the given hex colour. */
export function readableOn(hex: string): string {
  const onBlack = contrastRatio(hex, BLACK) ?? 0;
  const onWhite = contrastRatio(hex, WHITE) ?? 0;
  return onBlack >= onWhite ? BLACK : WHITE;
}

export interface NewsletterColourInput {
  /** Resolved band colour (the owner's section colour, or the theme surface). */
  band: string;
  /** Resolved text colour (the owner's text colour, or the theme text). */
  text: string;
  /** Resolved theme accent, the button colour. */
  accent: string;
  /** Resolved theme accent text, the button label colour. */
  accentText: string;
}

export interface NewsletterColourResult {
  /** Text colour to use, or null to keep the caller's own value (it passes). */
  text: string | null;
  /** Button colours, or null to keep the theme's button classes (the accent passes). */
  button: { background: string; color: string } | null;
}

/**
 * Keeps the store's colours when they pass and replaces only the ones that fail.
 * Returns hex values, so the caller can use them directly in a style.
 */
export function resolveNewsletterColours(input: NewsletterColourInput): NewsletterColourResult {
  const { band, text, accent, accentText } = input;

  // Cannot measure a non-hex colour, so keep the store values as they are.
  if ([band, text, accent, accentText].some((c) => !parseHex(c))) return { text: null, button: null };

  const textPasses = (contrastRatio(text, band) ?? 0) >= TEXT_MIN_CONTRAST;
  const resolvedText = textPasses ? null : readableOn(band);

  const buttonOnBand = contrastRatio(accent, band) ?? 0;
  if (buttonOnBand < BUTTON_BAND_MIN_CONTRAST) {
    // The accent vanishes on this band: use the black or white button that stands out more.
    const background = readableOn(band);
    return { text: resolvedText, button: { background, color: readableOn(background) } };
  }

  const labelPasses = (contrastRatio(accentText, accent) ?? 0) >= LABEL_MIN_CONTRAST;
  if (labelPasses) return { text: resolvedText, button: null };
  return { text: resolvedText, button: { background: accent, color: readableOn(accent) } };
}
