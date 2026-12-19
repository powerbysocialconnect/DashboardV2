/**
 * Text fonts and colours for one page part: part.text_style = { fonts, heading, body }.
 *
 * - fonts:   one of FONT_PAIRINGS ids, or "" for the theme's own fonts.
 * - heading: a theme colour name (never a hex value), or "" for the theme default.
 * - body:    a theme colour name, or "" for the theme default.
 *
 * Only names are stored. The storefront turns them into the theme's CSS variables, so an
 * owner cannot inject CSS, and a theme colour change updates every part that uses it.
 * An absent or empty text_style means the part renders exactly as before.
 */

export interface FontPairing {
  id: string;
  /** Plain-word name shown to owners. */
  name: string;
  /** Short description shown under the name. */
  hint: string;
  heading: { family: string; fallback: "serif" | "sans-serif"; spec: string };
  body: { family: string; fallback: "serif" | "sans-serif"; spec: string };
  /** Licence of both families (checked in the google/fonts repo under ofl/). */
  licence: "SIL Open Font License 1.1";
}

const OFL = "SIL Open Font License 1.1" as const;

/** Six safe pairings. All twelve families are free to use under the SIL Open Font License. */
export const FONT_PAIRINGS: readonly FontPairing[] = [
  {
    id: "classic",
    name: "Classic",
    hint: "Playfair Display and Source Sans 3",
    heading: { family: "Playfair Display", fallback: "serif", spec: "wght@400;700" },
    body: { family: "Source Sans 3", fallback: "sans-serif", spec: "wght@400;700" },
    licence: OFL,
  },
  {
    id: "modern",
    name: "Modern",
    hint: "Space Grotesk and Inter",
    heading: { family: "Space Grotesk", fallback: "sans-serif", spec: "wght@400;700" },
    body: { family: "Inter", fallback: "sans-serif", spec: "wght@400;700" },
    licence: OFL,
  },
  {
    id: "elegant",
    name: "Elegant",
    hint: "Cormorant Garamond and Montserrat",
    heading: { family: "Cormorant Garamond", fallback: "serif", spec: "wght@400;700" },
    body: { family: "Montserrat", fallback: "sans-serif", spec: "wght@400;700" },
    licence: OFL,
  },
  {
    id: "friendly",
    name: "Friendly",
    hint: "Poppins and Nunito Sans",
    heading: { family: "Poppins", fallback: "sans-serif", spec: "wght@400;700" },
    body: { family: "Nunito Sans", fallback: "sans-serif", spec: "wght@400;700" },
    licence: OFL,
  },
  {
    id: "bold",
    name: "Bold",
    hint: "Oswald and Open Sans",
    heading: { family: "Oswald", fallback: "sans-serif", spec: "wght@400;700" },
    body: { family: "Open Sans", fallback: "sans-serif", spec: "wght@400;700" },
    licence: OFL,
  },
  {
    id: "soft",
    name: "Soft serif",
    hint: "DM Serif Display and DM Sans",
    heading: { family: "DM Serif Display", fallback: "serif", spec: "" },
    body: { family: "DM Sans", fallback: "sans-serif", spec: "wght@400;700" },
    licence: OFL,
  },
];

/** Theme colours an owner can pick. Each maps to one theme CSS variable. */
export const TEXT_SWATCHES = [
  { id: "text", name: "Main text", cssVar: "--pc-text", token: "text" },
  { id: "muted", name: "Soft text", cssVar: "--pc-muted", token: "muted" },
  { id: "accent", name: "Brand colour", cssVar: "--pc-accent", token: "accent" },
] as const;

export type SwatchId = (typeof TEXT_SWATCHES)[number]["id"];

export interface TextStyle {
  fonts?: string;
  heading?: SwatchId;
  body?: SwatchId;
}

const SWATCH_IDS = TEXT_SWATCHES.map((s) => s.id) as readonly string[];

export function fontPairing(id: unknown): FontPairing | undefined {
  return typeof id === "string" ? FONT_PAIRINGS.find((p) => p.id === id) : undefined;
}

/** Rebuilds a text style from untrusted input. Returns undefined when nothing is set. */
export function cleanTextStyle(raw: unknown): TextStyle | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: TextStyle = {};
  if (fontPairing(r.fonts)) out.fonts = r.fonts as string;
  if (typeof r.heading === "string" && SWATCH_IDS.includes(r.heading)) out.heading = r.heading as SwatchId;
  if (typeof r.body === "string" && SWATCH_IDS.includes(r.body)) out.body = r.body as SwatchId;
  return Object.keys(out).length ? out : undefined;
}

function family(f: FontPairing["heading"]): string {
  return `'${f.family}', ${f.fallback}`;
}

/** Google Fonts stylesheet for one pairing. Built only from the fixed list above. */
export function pairingFontsHref(p: FontPairing): string {
  const q = [p.heading, p.body]
    .map((f) => `family=${f.family.replace(/ /g, "+")}${f.spec ? `:${f.spec}` : ""}`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${q}&display=swap`;
}

function swatchVar(id: SwatchId | undefined): string | undefined {
  const s = TEXT_SWATCHES.find((x) => x.id === id);
  return s ? `var(${s.cssVar})` : undefined;
}

export interface TextStyleScope {
  /** Data attributes for the wrapper. CSS in app/globals.css reads them. */
  attrs: Record<string, string>;
  /** CSS custom properties. Values are fixed strings from the lists above, never owner text. */
  vars: Record<string, string>;
  fontsHref: string | null;
}

/**
 * What the storefront wrapper needs for a part. Returns null when the part has no style,
 * so old parts get no wrapper at all. `colours: false` keeps fonts but drops colours
 * (used on parts with a dark or photo background, where light text is set by the look).
 */
export function textStyleScope(raw: unknown, opts: { colours?: boolean } = {}): TextStyleScope | null {
  const ts = cleanTextStyle(raw);
  if (!ts) return null;
  const attrs: Record<string, string> = {};
  const vars: Record<string, string> = {};
  let fontsHref: string | null = null;
  const pair = fontPairing(ts.fonts);
  if (pair) {
    attrs["data-pc-ts-fonts"] = pair.id;
    vars["--pc-font-heading"] = family(pair.heading);
    vars["--pc-font-body"] = family(pair.body);
    fontsHref = pairingFontsHref(pair);
  }
  if (opts.colours !== false) {
    const h = swatchVar(ts.heading);
    const b = swatchVar(ts.body);
    if (h) {
      attrs["data-pc-ts-heading"] = ts.heading!;
      vars["--pcs-heading"] = h;
    }
    if (b) {
      attrs["data-pc-ts-body"] = ts.body!;
      vars["--pcs-body"] = b;
    }
  }
  if (!Object.keys(attrs).length) return null;
  attrs["data-pc-ts"] = "";
  return { attrs, vars, fontsHref };
}

/* ---------- Contrast check for the editor ---------- */

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function luminance([r, g, b]: [number, number, number]): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** WCAG contrast ratio between two hex colours, or null when either is not a plain hex. */
export function contrastRatio(a: string, b: string): number | null {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  if (!x || !y) return null;
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}
