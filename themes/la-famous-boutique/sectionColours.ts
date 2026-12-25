import type { CSSProperties } from "react";

export type RawSectionStyle = Record<string, string> | CSSProperties | undefined;

export interface LfbSectionAttrs {
  style: CSSProperties | undefined;
  "data-own-bg"?: "";
  "data-own-ink"?: "";
}

const EMPTY_ATTRS: LfbSectionAttrs = { style: undefined };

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
