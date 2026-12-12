/**
 * Contrast rules for the newsletter sign-up section.
 * - Button against the section background: at least 3:1 (WCAG non-text).
 * - Text against the section background: at least 4.5:1 (WCAG AA).
 *
 * Only hex colours can be measured here. A CSS variable (for example `var(--pc-surface)`)
 * depends on the theme tokens at runtime, so it is left as the theme sets it.
 */

export const BUTTON_MIN_CONTRAST = 3;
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

/** Whichever of black or white contrasts more with the given hex colour. Always at least 4.5:1. */
export function readableOn(hex: string): string {
  const onBlack = contrastRatio(hex, BLACK) ?? 0;
  const onWhite = contrastRatio(hex, WHITE) ?? 0;
  return onBlack >= onWhite ? BLACK : WHITE;
}

export interface NewsletterColours {
  /** Text colour to use. Unchanged unless it fails 4.5:1 on a measurable background. */
  text: string;
  /** Button colours when the background is measurable and the theme accent may fail. Null = use the theme accent. */
  button: { background: string; color: string } | null;
}

/**
 * Picks colours that meet the rules when the background is a hex colour.
 * When the background is a CSS variable, nothing can be measured, so the theme values are kept.
 */
export function resolveNewsletterColours(bg: string, text: string): NewsletterColours {
  if (!parseHex(bg)) return { text, button: null };

  const textOk = parseHex(text) ? (contrastRatio(text, bg) ?? 0) >= TEXT_MIN_CONTRAST : false;
  const safeText = textOk ? text : readableOn(bg);

  // The accent may fail on this background, so use the black or white button that contrasts more.
  const buttonBackground = readableOn(bg);
  const buttonColor = buttonBackground === BLACK ? WHITE : BLACK;
  return { text: safeText, button: { background: buttonBackground, color: buttonColor } };
}
