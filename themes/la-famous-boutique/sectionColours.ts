import type { CSSProperties } from "react";

export type RawSectionStyle = Record<string, string> | CSSProperties | undefined;

export interface LfbSectionAttrs {
  style: CSSProperties | undefined;
  "data-own-bg"?: "";
  "data-own-bg-dark"?: "";
  "data-own-ink"?: "";
}

const EMPTY_ATTRS: LfbSectionAttrs = { style: undefined };

/**
 * Returns true when a hex colour has dark relative luminance.
 * Uses the exact equal-contrast crossover between the base ink (L=0.0044) and
 * white (L=1.0), which is sqrt((0.0044+0.05)*(1+0.05)) - 0.05 = 0.189 (~0.19).
 * Mid-tones above 0.19 keep the base ink logo and base red; darker backgrounds
 * switch to the light logo and accessible lighter red.
 */
export function isDarkBgColour(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  const m = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return false;
  const raw = m[1];
  const hex = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum < 0.19;
}

/**
 * Adapts the stall kit's `sectionStyle(id)` output for La Famous Boutique sections.
 * - `mode: "standard"` (default): maps `color` to `--lfb-ink` / `--lfb-text2` and
 *   `backgroundColor` to `--lfb-page`.
 * - `mode: "surface"` (used by dark-by-default bars like footer, strip, and
 *   announcement bar whose CSS sets `background: var(--lfb-ink)`): applies
 *   background, `color`, and `--lfb-section-ink` without overwriting `--lfb-ink`.
 * Returns no inline styles or data attributes when nothing is saved so untouched
 * pages look identical.
 */
export function lfbSectionAttrs(
  raw: RawSectionStyle,
  mode: "standard" | "surface" = "standard"
): LfbSectionAttrs {
  if (!raw) return EMPTY_ATTRS;
  const s = raw as Record<string, string | undefined>;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(s)) {
    if (typeof v === "string" && v.length > 0) {
      out[k] = v;
    }
  }
  if (Object.keys(out).length === 0) return EMPTY_ATTRS;

  const hasBg = Boolean(out.backgroundColor || out.backgroundImage);
  const isDarkBg = isDarkBgColour(out.backgroundColor);
  const ink = out.color;
  if (ink) {
    out["--lfb-section-ink"] = ink;
    if (mode === "standard") {
      out["--lfb-ink"] = ink;
      out["--lfb-text2"] = out["--stall-mute"] || ink;
    }
  }
  if (mode === "standard" && out.backgroundColor) {
    out["--lfb-page"] = out.backgroundColor;
  }

  return {
    style: out as CSSProperties,
    ...(hasBg ? { "data-own-bg": "" as const } : {}),
    ...(isDarkBg ? { "data-own-bg-dark": "" as const } : {}),
    ...(ink ? { "data-own-ink": "" as const } : {}),
  };
}

/**
 * Merges `sectionStyle("announcement_bar")` with the legacy direct
 * `announcementBg` / `announcementTextColor` fields.
 */
export function lfbAnnouncementAttrs(
  rawSectionStyle: RawSectionStyle,
  legacyBg?: string,
  legacyText?: string
): LfbSectionAttrs {
  const base = lfbSectionAttrs(rawSectionStyle, "surface");
  const merged: Record<string, string> = {
    ...(base.style as Record<string, string> | undefined),
  };
  if (!merged.backgroundColor && !merged.backgroundImage && legacyBg) {
    merged.background = legacyBg;
  }
  if (!merged.color && legacyText) {
    merged.color = legacyText;
    merged["--lfb-section-ink"] = legacyText;
  }
  if (Object.keys(merged).length === 0) return EMPTY_ATTRS;
  const hasBg = Boolean(merged.backgroundColor || merged.backgroundImage || merged.background);
  const hasInk = Boolean(merged.color);
  return {
    style: merged as CSSProperties,
    ...(hasBg ? { "data-own-bg": "" as const } : {}),
    ...(hasInk ? { "data-own-ink": "" as const } : {}),
  };
}
