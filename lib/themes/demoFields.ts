/**
 * Demo words declared on the schema (`isDemo` on a field or list item field).
 *
 * The editor and the demo show them; a live website never does while they are
 * untouched. Used by the live filter and the coverage guard in ./liveHonestWords,
 * so a theme that copies the shop kit is covered with its own sample words.
 */
import type { ThemeDefinition, ThemeFieldDefinition } from "./types";

type Item = Record<string, unknown>;

const norm = (value: unknown): string => String(value ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** Plain interface words in the kit that are true on any website. */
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

/** What the live website shows for one demo field; the same value back when it is the owner's. */
function liveValueOf(field: ThemeFieldDefinition, value: unknown): unknown {
  if (field.type !== "repeater") {
    const sample = norm(field.defaultValue);
    return sample && norm(value) === sample ? (field.liveValue ?? "") : value;
  }
  if (!Array.isArray(value)) return value;
  const demoKeys = (field.itemFields ?? []).filter((f) => f.isDemo);
  // Without per-word flags the whole untouched row goes.
  if (demoKeys.length === 0) {
    const kept = (value as Item[]).filter((item) => !isSampleRow(field, item));
    return kept.length === value.length ? value : kept;
  }
  // With them the row stays (its photo and link) and only the sample words change.
  let changed = false;
  const next = (value as Item[]).map((item) => {
    const row = { ...item };
    for (const f of demoKeys) {
      const current = norm(row[f.key]);
      if (!current || !defaultItems(field).some((d) => norm(d[f.key]) === current)) continue;
      const live = f.liveValue ?? "";
      if (norm(live) === current) continue;
      row[f.key] = live;
      changed = true;
    }
    return row;
  });
  return changed ? next : value;
}

export function applyDemoFields(
  theme: ThemeDefinition | null | undefined,
  section: Record<string, any>,
  isKept: (fieldKey: string, value: unknown) => boolean
): Record<string, any> {
  let next = section;
  for (const field of fieldsFor(theme, String(section.type ?? ""), String(section.id ?? section.type ?? ""))) {
    const value = section[field.key];
    if (value === undefined || isKept(field.key, value)) continue;
    const live = liveValueOf(field, value);
    if (live !== value) next = { ...next, [field.key]: live };
  }
  return next;
}

export function holdsDemoWords(
  theme: ThemeDefinition | null | undefined,
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  value: unknown
): boolean {
  const field = fieldsFor(theme, sectionType, sectionId).find((f) => f.key === fieldKey);
  return Boolean(field) && liveValueOf(field as ThemeFieldDefinition, value) !== value;
}

/** The plain words a live website shows in place of an untouched sample line; "" when the line is hidden. */
export function demoReplacement(
  theme: ThemeDefinition | null | undefined,
  sectionType: string,
  sectionId: string,
  fieldKey: string,
  value: unknown
): string {
  const field = fieldsFor(theme, sectionType, sectionId).find((f) => f.key === fieldKey);
  if (!field || field.type === "repeater") return "";
  const live = liveValueOf(field, value);
  return live !== value ? String(live) : "";
}

/** Every text default is either marked isDemo or is a plain interface word. */
export function auditDemoFields(theme: ThemeDefinition, alsoNeutral: ReadonlySet<string>): { location: string; value: string }[] {
  const findings: { location: string; value: string }[] = [];
  const check = (location: string, value: unknown) => {
    const word = norm(value);
    if (word && !NEUTRAL_KIT_WORDS.has(word) && !alsoNeutral.has(word)) findings.push({ location, value: String(value) });
  };
  const textual = (type: string) => type === "text" || type === "textarea" || type === "richtext";

  for (const section of theme.editableSections) {
    for (const field of section.fields) {
      // isSample without isDemo: generic sample content a live website shows too.
      if (field.isSample && !field.isDemo) continue;
      if (textual(field.type) && !field.isDemo) check(`${section.id}.${field.key}`, field.defaultValue);
      if (field.type !== "repeater") continue;
      const demoKeys = new Set((field.itemFields ?? []).filter((f) => f.isDemo).map((f) => f.key));
      if (field.isDemo && demoKeys.size === 0) continue;
      for (const item of defaultItems(field)) {
        for (const f of field.itemFields ?? []) {
          if (textual(f.type) && !demoKeys.has(f.key) && !f.isSample) check(`${section.id}.${field.key}.${f.key}`, item[f.key]);
        }
      }
    }
  }
  return findings;
}
