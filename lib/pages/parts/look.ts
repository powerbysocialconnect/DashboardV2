/**
 * Shared look settings for every owner part: part.look = { background, backgroundImage,
 * darkness, spaceAbove, spaceBelow }. Only known keys are kept, and the photo address is
 * checked, so no free CSS or HTML is ever stored. An absent look means the part renders
 * exactly as before.
 */
export const LOOK_BACKGROUNDS = ["none", "brand", "photo"] as const;
export const LOOK_SPACES = ["none", "s", "m", "l"] as const;

export type LookBackground = (typeof LOOK_BACKGROUNDS)[number];
export type LookSpace = (typeof LOOK_SPACES)[number];

export interface PartLook {
  background?: LookBackground;
  /** Path (/...) or https:// address of an uploaded photo. Only used when background is "photo". */
  backgroundImage?: string;
  /** How dark the veil over a photo is, 0 to 80 in steps of 5. */
  darkness?: number;
  spaceAbove?: LookSpace;
  spaceBelow?: LookSpace;
}

const SAFE_IMAGE = /^(\/(?![\/\\])|https:\/\/)[^"'()\\\s<>]*$/i;

export function isSafeBackgroundImage(url: string): boolean {
  return url.length <= 2000 && SAFE_IMAGE.test(url);
}

function pick<T extends string>(v: unknown, allowed: readonly T[]): T | undefined {
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

export function cleanLook(raw: unknown): PartLook | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const look: PartLook = {};
  const background = pick(r.background, LOOK_BACKGROUNDS);
  if (background) look.background = background;
  // Kept even when unsafe, so the save refuses it visibly; lookRender never draws an unsafe address.
  if (typeof r.backgroundImage === "string") look.backgroundImage = r.backgroundImage.slice(0, 2000);
  if (typeof r.darkness === "number" && Number.isFinite(r.darkness)) {
    look.darkness = Math.min(80, Math.max(0, Math.round(r.darkness / 5) * 5));
  }
  const above = pick(r.spaceAbove, LOOK_SPACES);
  if (above) look.spaceAbove = above;
  const below = pick(r.spaceBelow, LOOK_SPACES);
  if (below) look.spaceBelow = below;
  return Object.keys(look).length ? look : undefined;
}

/** Short, plain text from untrusted input. */
export function cleanText(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

const SPACE_ABOVE: Record<LookSpace, string> = { none: "", s: "pt-6 md:pt-8", m: "pt-12 md:pt-16", l: "pt-20 md:pt-28" };
const SPACE_BELOW: Record<LookSpace, string> = { none: "", s: "pb-6 md:pb-8", m: "pb-12 md:pb-16", l: "pb-20 md:pb-28" };

export interface LookRender {
  /** Classes for the outer wrapper. */
  className: string;
  /** Inline style: theme colours for "brand", the photo address for "photo". */
  style: { backgroundColor?: string; color?: string; backgroundImage?: string; backgroundSize?: string; backgroundPosition?: string };
  /** Dark veil over a photo, 0 to 1 (already applied in the background). Zero means no veil. */
  veil: number;
  /** True when the background is dark, so text uses the light colour. */
  dark: boolean;
}

/**
 * Turns a look into wrapper classes and styles. Returns null when there is no look, so the
 * part renders exactly as it did before.
 */
export function lookRender(look: PartLook | undefined): LookRender | null {
  if (!look) return null;
  const background = look.background ?? "none";
  const above = SPACE_ABOVE[look.spaceAbove ?? "none"];
  const below = SPACE_BELOW[look.spaceBelow ?? "none"];
  const spacing = [above, below].filter(Boolean).join(" ");
  if (background === "brand") {
    return {
      className: spacing,
      style: { backgroundColor: "var(--pc-accent)", color: "var(--pc-accent-text)" },
      veil: 0,
      dark: true,
    };
  }
  if (background === "photo" && look.backgroundImage && isSafeBackgroundImage(look.backgroundImage)) {
    const veil = (look.darkness ?? 40) / 100;
    return {
      className: `[&_*]:!text-white ${spacing}`.trim(),
      style: {
        backgroundImage: `linear-gradient(rgba(0,0,0,${veil}), rgba(0,0,0,${veil})), url("${look.backgroundImage}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        color: "#ffffff",
      },
      veil,
      dark: true,
    };
  }
  return spacing ? { className: spacing, style: {}, veil: 0, dark: false } : null;
}

/**
 * Sanitises one text field in place, only when the saved part has it as a string.
 * Missing fields stay missing, so old pages keep their exact stored values.
 */
export function keepText(out: Record<string, unknown>, raw: Record<string, unknown>, key: string, max: number): void {
  if (typeof raw[key] === "string") out[key] = (raw[key] as string).slice(0, max);
}

/** Applies the look to the output: a valid look is kept, anything else is removed. */
export function applyLook(out: Record<string, unknown>, raw: Record<string, unknown>): void {
  const look = cleanLook(raw.look);
  if (look) out.look = look;
  else delete out.look;
}
