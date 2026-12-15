/**
 * Button look for the Button part. Only the four fields below are read.
 * An empty or unknown value falls back to the original look, so old pages render the same.
 */
export const BUTTON_STYLES = ["solid", "outline", "text"] as const;
export const BUTTON_SHAPES = ["square", "rounded", "pill"] as const;
export const BUTTON_SIZES = ["s", "m", "l"] as const;

export type ButtonStyle = (typeof BUTTON_STYLES)[number];
export type ButtonShape = (typeof BUTTON_SHAPES)[number];
export type ButtonSize = (typeof BUTTON_SIZES)[number];

export interface ButtonStyleFields {
  cta_button_style?: unknown;
  cta_button_shape?: unknown;
  cta_button_size?: unknown;
  cta_button_arrow?: unknown;
}

export interface ReadButtonStyle {
  style: ButtonStyle;
  shape: ButtonShape;
  size: ButtonSize;
  arrow: boolean;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** Reads the four button fields, with the original look as the fallback. */
export function readButtonStyle(input: object): ReadButtonStyle {
  const part = input as ButtonStyleFields;
  return {
    style: pick(part.cta_button_style, BUTTON_STYLES, "outline"),
    shape: pick(part.cta_button_shape, BUTTON_SHAPES, "square"),
    size: pick(part.cta_button_size, BUTTON_SIZES, "m"),
    arrow: part.cta_button_arrow === true,
  };
}

const SIZE_CLASS: Record<ButtonSize, string> = {
  s: "px-5 py-2 text-[10px]",
  m: "px-8 py-3 text-[11px]",
  l: "px-10 py-4 text-[12px]",
};

const SHAPE_CLASS: Record<ButtonShape, string> = {
  square: "rounded-none",
  rounded: "rounded-md",
  pill: "rounded-full",
};

/**
 * Classes for the storefront link. The outline, square, medium setting returns the
 * exact original class string, so pages saved before this change look the same.
 */
const ORIGINAL_CLASSES = "inline-flex min-h-[44px] items-center border-2 border-current px-8 py-3 text-[11px] font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-80";

export function buttonStyleClasses(input: object): string {
  const part = input as ButtonStyleFields;
  const touched = [part.cta_button_style, part.cta_button_shape, part.cta_button_size].some((v) => v !== undefined && v !== "");
  if (!touched) return ORIGINAL_CLASSES;
  const s = readButtonStyle(part);
  const base = "inline-flex min-h-[44px] items-center justify-center gap-2 font-bold uppercase tracking-[0.2em] transition-opacity hover:opacity-80";
  const look =
    s.style === "solid"
      ? "border-2 border-[var(--pc-accent,#141312)] bg-[var(--pc-accent,#141312)] text-[var(--pc-accent-text,#ffffff)]"
      : s.style === "text"
        ? "border-2 border-transparent underline underline-offset-8"
        : "border-2 border-current";
  const size = SIZE_CLASS[s.size];
  const shape = s.style === "text" ? "rounded-none" : SHAPE_CLASS[s.shape];
  return [base, look, size, shape].join(" ").replace(/\s+/g, " ").trim();
}
