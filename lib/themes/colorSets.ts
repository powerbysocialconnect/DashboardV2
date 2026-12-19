import type { ThemeColorPreset, ThemeTokenDefinition } from "./types";
import { BUTTON_TOKEN_AUTO, BUTTON_TOKEN_KEYS } from "./buttonColours";

/** The theme colour settings a colour set fills in. */
export const COLOR_SET_TOKEN_KEYS = ["background", "surface", "text", "accent", "accentText"] as const;
export type ColorSetTokenKey = (typeof COLOR_SET_TOKEN_KEYS)[number];

function isButtonKey(key: string): boolean {
  return (BUTTON_TOKEN_KEYS as readonly string[]).includes(key);
}

/**
 * Optional colour settings a set can carry (soft text and the strip band). They are written
 * only when the theme has the token AND one of its sets uses it. A set that leaves one out
 * writes an empty value, which returns the theme default, so switching sets never keeps the
 * last set's band or soft text. Themes whose sets never use them are unaffected.
 */
export const OPTIONAL_COLOR_SET_KEYS = ["muted", "motion_stripBg", "motion_stripText", "border"] as const;
export type OptionalColorSetKey = (typeof OPTIONAL_COLOR_SET_KEYS)[number];

function norm(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function optionalKeysInUse(
  presets: ThemeColorPreset[],
  tokens: Pick<ThemeTokenDefinition, "key">[]
): OptionalColorSetKey[] {
  const has = new Set(tokens.map((t) => t.key));
  return OPTIONAL_COLOR_SET_KEYS.filter(
    (key) => has.has(key) && presets.some((p) => typeof p?.[key] === "string" && p[key])
  );
}

/**
 * The colour values one set would write. Only colour settings that this theme really
 * has are included, so a theme without e.g. "surface" is never given one. A set that
 * leaves surface or button text out uses the page colour or white, like the old card did.
 */
export function colorSetValues(
  preset: ThemeColorPreset,
  tokens: Pick<ThemeTokenDefinition, "key">[],
  presets: ThemeColorPreset[] = [preset]
): Record<string, string> {
  const has = new Set(tokens.map((t) => t.key));
  const all: Record<ColorSetTokenKey, string> = {
    background: preset.background,
    surface: preset.surface || preset.background,
    text: preset.text,
    accent: preset.accent,
    accentText: preset.accentText || "#FFFFFF",
  };
  const out: Record<string, string> = {};
  for (const key of COLOR_SET_TOKEN_KEYS) if (has.has(key)) out[key] = all[key];
  // A set also sets the site-wide button colours: back to Auto, so the buttons follow the
  // set's own colours. Colours chosen on single buttons are section content and are not touched.
  for (const key of BUTTON_TOKEN_KEYS) if (has.has(key)) out[key] = BUTTON_TOKEN_AUTO[key];
  for (const key of optionalKeysInUse(presets, tokens)) {
    const value = preset[key];
    out[key] = typeof value === "string" ? value : "";
  }
  return out;
}

/** Colour sets the theme offers (only well-formed ones). */
export function usableColorSets(presets: ThemeColorPreset[] | undefined): ThemeColorPreset[] {
  return (presets ?? []).filter(
    (p) => p && typeof p.name === "string" && p.name && p.background && p.text && p.accent
  );
}

/** True when every colour the set controls already has the set's value. */
export function isColorSetSelected(
  preset: ThemeColorPreset,
  tokens: ThemeTokenDefinition[],
  values: Record<string, unknown>,
  presets?: ThemeColorPreset[]
): boolean {
  const wanted = colorSetValues(preset, tokens, presets);
  // Button colours are the owner's own choice: they never decide whether a set shows as selected.
  const keys = Object.keys(wanted).filter((k) => !isButtonKey(k));
  if (keys.length === 0) return false;
  const defaults = new Map(tokens.map((t) => [t.key, t.defaultValue]));
  // An empty wanted value means "theme default": it matches when nothing is saved for it,
  // or when the shown value already is the theme default (a fresh store shows defaults).
  return keys.every((key) => {
    const shown = values[key] ?? defaults.get(key);
    if (wanted[key] === "") {
      return norm(values[key]) === "" || norm(shown) === norm(defaults.get(key));
    }
    return norm(shown) === norm(wanted[key]);
  });
}

/**
 * Undo is only safe while the colours still equal the set that was just applied: after a
 * hand change, a theme switch or a discard, "undo" would overwrite newer work.
 */
export function canUndoColorSet(
  applied: Record<string, string>,
  tokens: ThemeTokenDefinition[],
  values: Record<string, unknown>
): boolean {
  // Only the colours themselves count: the owner's button colours do not block undo.
  const keys = Object.keys(applied).filter((k) => !isButtonKey(k));
  if (keys.length === 0) return false;
  const defaults = new Map(tokens.map((t) => [t.key, t.defaultValue]));
  return keys.every((key) => norm(values[key] ?? defaults.get(key)) === norm(applied[key]));
}
