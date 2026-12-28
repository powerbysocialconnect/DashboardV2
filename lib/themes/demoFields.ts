/**
 * Demo fields helper (`isDemo` on theme schema fields).
 *
 * Ready out of the box (Founder rule, 28 Dec 2026):
 * Switched-on sections show their sample words and photos live from the first minute.
 * Only brand-identity fallback fields (store/stall name, copyright, stall URL) and
 * preview-only stall sample socials are blanked when untouched on live, so the
 * layout falls back to the owner's real store/stall name and never links to sample
 * social handles.
 */
import type { ThemeDefinition, ThemeFieldDefinition } from "./types";

type Item = Record<string, unknown>;

const norm = (value: unknown): string => String(value ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** Plain interface words in the kit (kept exported for compatibility). */
export const NEUTRAL_KIT_WORDS: ReadonlySet<string> = new Set(
  [
    "shop all", "menu", "close", "search", "bag", "shop now", "latest products", "view all", "browse",
    "shop by collection", "news from us", "get new arrivals by email.", "you@example.com", "subscribe",
    "home", "shop", "add to bag", "size guide", "sold out", "unavailable", "adding...", "buy it now",
    "quantity", "sku:", "only {count} left", "only {count} left in {variant}", "categories:", "new",
    "you may also like", "explore all", "{product}", "size", "details", "fit notes", "your bag",
    "your bag is empty", "add something you like and it shows here.", "continue shopping", "subtotal",
    "total", "total before delivery", "our story", "blog", "checkout", "going to payment...", "remove", "discount code",
    "enter a code", "apply", "help", "follow", "contact",
    "size, chest (cm), waist (cm)",
  ].map(norm)
);

/** Brand-identity fields that fall back to the store/stall's own name or URL when untouched. */
const BRAND_FALLBACK_KEYS: ReadonlySet<string> = new Set([
  "logoText",
  "wordmarkText",
  "brandName",
  "stallName",
  "copyrightText",
  "displayUrl",
]);

export const usesDemoFields = (theme?: ThemeDefinition | null): boolean =>
  Boolean(theme?.editableSections.some((s) => s.fields.some((f) => f.isDemo)));

function fieldsFor(theme: ThemeDefinition | null | undefined, sectionType: string, sectionId: string): ThemeFieldDefinition[] {
  const sections = theme?.editableSections ?? [];
  const def = sections.find((s) => s.id === sectionId) ?? sections.find((s) => s.type === sectionType);
  return def?.fields.filter((f) => f.isDemo) ?? [];
}

const defaultItems = (field: ThemeFieldDefinition): Item[] =>
  Array.isArray(field.defaultValue) ? (field.defaultValue as Item[]) : [];

/** A list row that still equals one of the sample rows in every field. */
const isSampleRow = (field: ThemeFieldDefinition, item: Item): boolean =>
  defaultItems(field).some((d) => (field.itemFields ?? []).every((f) => norm(item?.[f.key]) === norm(d[f.key])));

/**
 * Applies only the live-safe fallbacks kept under the Ready-out-of-the-box rule:
 * 1. Brand name / stall name / display URL fall back to the real store/stall identity.
 * 2. Stall sample social handles stay preview-only (THEME_STANDARD section 5).
 * All other `isDemo` text/list fields stay visible on live stores as shipped.
 */
export function applyDemoFields(
  theme: ThemeDefinition | null | undefined,
  section: Record<string, any>,
  _isKept?: (fieldKey: string, value: unknown) => boolean
): Record<string, any> {
  const sectionType = String(section.type ?? "");
  const sectionId = String(section.id ?? sectionType);
  let next = section;

  for (const field of fieldsFor(theme, sectionType, sectionId)) {
    const value = section[field.key];
    if (value === undefined) continue;

    // 1. Brand identity fallback: untouched demo brand name blanks so layout uses store.name
    if (field.type !== "repeater" && BRAND_FALLBACK_KEYS.has(field.key)) {
      const sample = norm(field.defaultValue);
      if (sample && norm(value) === sample) {
        const live = field.liveValue !== undefined ? field.liveValue : "";
        if (live !== value) next = { ...next, [field.key]: live };
      }
      continue;
    }

    // 2. Stall sample socials stay preview-only (THEME_STANDARD section 5)
    if ((sectionType === "stall_profile" || sectionId === "profile") && field.key === "socials" && Array.isArray(value)) {
      const kept = (value as Item[]).filter((item) => !isSampleRow(field, item));
      if (kept.length !== value.length) {
        next = { ...next, [field.key]: kept };
      }
    }
  }

  return next;
}

/** Under Ready-out-of-the-box, the editor never warns that live hides sample words. */
export function holdsDemoWords(
  _theme: ThemeDefinition | null | undefined,
  _sectionType: string,
  _sectionId: string,
  _fieldKey: string,
  _value: unknown
): boolean {
  return false;
}

/** Under Ready-out-of-the-box, untouched sample lines are not reworded in the editor hint. */
export function demoReplacement(
  _theme: ThemeDefinition | null | undefined,
  _sectionType: string,
  _sectionId: string,
  _fieldKey: string,
  _value: unknown
): string {
  return "";
}

/** Kept exported for compatibility; promise/claim safety is audited in liveHonestWords.ts. */
export function auditDemoFields(
  _theme: ThemeDefinition,
  _alsoNeutral: ReadonlySet<string>
): { location: string; value: string }[] {
  return [];
}
