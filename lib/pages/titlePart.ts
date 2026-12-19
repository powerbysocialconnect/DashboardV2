/**
 * Title part: a big heading with an optional small label above and an optional softer second line.
 * Only these fixed values are allowed. No CSS or HTML is ever stored from this part.
 */

export const TITLE_SIZES = ["s", "m", "l", "xl"] as const;
export type TitleSize = (typeof TITLE_SIZES)[number];

export const TITLE_ALIGNS = ["left", "center"] as const;
export type TitleAlign = (typeof TITLE_ALIGNS)[number];

export const TITLE_LEVELS = ["h1", "h2"] as const;
export type TitleLevel = (typeof TITLE_LEVELS)[number];

export const TITLE_SIZE_LABELS: Record<TitleSize, string> = {
  s: "Small",
  m: "Medium",
  l: "Large",
  xl: "Extra large (main title)",
};

export const TITLE_MAX_CHARS = 160;

export interface TitleFields {
  title_text?: string;
  title_size?: TitleSize;
  title_label?: string;
  title_subtitle?: string;
  title_align?: TitleAlign;
  title_level?: TitleLevel;
}

/** Turn whatever is stored into safe, complete values for rendering. */
export function readTitle(part: TitleFields & Record<string, unknown>) {
  const size = (TITLE_SIZES as readonly string[]).includes(String(part.title_size)) ? (part.title_size as TitleSize) : "l";
  const align = (TITLE_ALIGNS as readonly string[]).includes(String(part.title_align)) ? (part.title_align as TitleAlign) : "left";
  const level = (TITLE_LEVELS as readonly string[]).includes(String(part.title_level)) ? (part.title_level as TitleLevel) : "h2";
  return {
    text: clip(part.title_text),
    size,
    label: clip(part.title_label),
    subtitle: clip(part.title_subtitle),
    align,
    level,
  };
}

function clip(v: unknown): string {
  return typeof v === "string" ? v.slice(0, TITLE_MAX_CHARS) : "";
}

export function titleSizeClass(size: TitleSize): string {
  switch (size) {
    case "s":
      return "text-2xl md:text-3xl";
    case "m":
      return "text-3xl md:text-4xl";
    case "l":
      return "text-4xl md:text-6xl";
    case "xl":
      return "text-[2.6rem] leading-[0.95] sm:text-6xl md:text-[5.5rem]";
  }
}

/** Checks a title part's fields. Returns true or an error message. */
export function validateTitleFields(p: TitleFields & Record<string, unknown>): true | string {
  if (p.title_text !== undefined && typeof p.title_text !== "string") return "Title text must be words";
  if (p.title_label !== undefined && typeof p.title_label !== "string") return "Label must be words";
  if (p.title_subtitle !== undefined && typeof p.title_subtitle !== "string") return "Second line must be words";
  for (const k of ["title_text", "title_label", "title_subtitle"] as const) {
    if (typeof p[k] === "string" && (p[k] as string).length > TITLE_MAX_CHARS) return `Keep the title text under ${TITLE_MAX_CHARS} characters`;
  }
  if (p.title_size !== undefined && !(TITLE_SIZES as readonly string[]).includes(String(p.title_size))) return "Title size must be S, M, L or XL";
  if (p.title_align !== undefined && !(TITLE_ALIGNS as readonly string[]).includes(String(p.title_align))) return "Title alignment must be left or centre";
  if (p.title_level !== undefined && !(TITLE_LEVELS as readonly string[]).includes(String(p.title_level))) return "Title level must be H1 or H2";
  return true;
}
