import type {
  EditorZone,
  FieldGroup,
  FieldLevel,
  ThemeFieldDefinition,
  ThemeSectionDefinition,
} from "./types";

export type EditorMode = "simple" | "advanced";

export const MAX_SIMPLE_FIELDS_PER_SECTION = 6;

/**
 * Settings the owner must not edit inside the theme editor because they have one
 * home elsewhere. The store name lives in Settings, Brand and logo; the old header
 * "store name" text is kept in saved data but no longer shown or used by live stores.
 */
export const OWNER_HIDDEN_FIELD_KEYS: readonly string[] = ["logoText", "brandName"];

export function isOwnerHiddenField(field: Pick<ThemeFieldDefinition, "key">): boolean {
  return OWNER_HIDDEN_FIELD_KEYS.includes(field.key);
}

const ADVANCED_KEY_RE =
  /anchor|aria|offset|css|class|padding|margin|radius|aspect|columns|cardstyle|overlay|opacity|font/i;
const STYLE_KEY_RE = /color|bg|background|font|style|radius|overlay|opacity/i;
const LAYOUT_KEY_RE =
  /layout|align|columns|grid|spacing|padding|margin|height|width|position|order|limit|count|offset|skip/i;

export function inferFieldLevel(field: ThemeFieldDefinition): FieldLevel {
  if (field.level === "simple" || field.level === "advanced") {
    return field.level;
  }
  if (field.type === "font") {
    return "advanced";
  }
  if (ADVANCED_KEY_RE.test(field.key)) {
    return "advanced";
  }
  return "simple";
}

export function inferFieldGroup(field: ThemeFieldDefinition): FieldGroup {
  if (field.group === "content" || field.group === "layout" || field.group === "style") {
    return field.group;
  }
  if (field.type === "color" || field.type === "font" || STYLE_KEY_RE.test(field.key)) {
    return "style";
  }
  if (LAYOUT_KEY_RE.test(field.key)) {
    return "layout";
  }
  return "content";
}

export function inferSectionZone(section: Pick<ThemeSectionDefinition, "id" | "type" | "zone">): EditorZone {
  if (section.zone === "header" || section.zone === "page" || section.zone === "footer") {
    return section.zone;
  }
  // Underscores and hyphens count as word breaks, so announcement_bar and site-footer are found.
  const idLower = `${section.id} ${section.type}`.toLowerCase().replace(/[_-]+/g, " ");
  if (/\b(header|navbar|announcement|topbar|nav)\b/.test(idLower)) {
    return "header";
  }
  if (/\b(footer)\b/.test(idLower)) {
    return "footer";
  }
  return "page";
}

export function isFieldVisibleByCondition(
  field: ThemeFieldDefinition,
  values: Record<string, unknown>
): boolean {
  const cond = field.visibleWhen;
  if (!cond) return true;

  const actual = values[cond.field];

  if ("equals" in cond && cond.equals !== undefined) {
    if (actual !== cond.equals) return false;
  }
  if ("notEquals" in cond && cond.notEquals !== undefined) {
    if (actual === cond.notEquals) return false;
  }
  if (Array.isArray(cond.in)) {
    if (!cond.in.includes(actual)) return false;
  }
  return true;
}

export interface FilteredSectionFields {
  visible: ThemeFieldDefinition[];
  byGroup: Record<FieldGroup, ThemeFieldDefinition[]>;
  hiddenAdvancedCount: number;
  hiddenConditionalCount: number;
}

export function filterSectionFields(
  fields: ThemeFieldDefinition[],
  values: Record<string, unknown>,
  mode: EditorMode
): FilteredSectionFields {
  const visible: ThemeFieldDefinition[] = [];
  const byGroup: Record<FieldGroup, ThemeFieldDefinition[]> = {
    content: [],
    layout: [],
    style: [],
  };

  let hiddenAdvancedCount = 0;
  let hiddenConditionalCount = 0;

  for (const field of fields) {
    if (!isFieldVisibleByCondition(field, values)) {
      hiddenConditionalCount += 1;
      continue;
    }

    const level = inferFieldLevel(field);
    if (mode === "simple" && level === "advanced" && !field.required) {
      hiddenAdvancedCount += 1;
      continue;
    }

    visible.push(field);
    const group = inferFieldGroup(field);
    byGroup[group].push(field);
  }

  return {
    visible,
    byGroup,
    hiddenAdvancedCount,
    hiddenConditionalCount,
  };
}

/** Controls a part shows when it opens, the "Show this part" switch included. */
export const MAX_VISIBLE_PART_CONTROLS = 6;

/** Item fields a list row shows when open; the rest sit behind "More options". */
export const MAX_VISIBLE_ROW_FIELDS = 4;

/** Category/product pickers, picture, link and text fields come first so core inputs stay on show. */
const ROW_PRIORITY: Record<string, number> = {
  category_pick: 0,
  category_link: 0,
  product_pick: 0,
  image: 1,
  url: 2,
  text: 3,
  textarea: 4,
  richtext: 4,
};

function rowPriority(field: ThemeFieldDefinition): number {
  return ROW_PRIORITY[field.type] ?? 4;
}

/**
 * Splits fields into the ones shown when a list row opens and the ones behind "More options".
 * Simple fields come first (required fields always count as simple). Advanced fields go behind
 * "More options". Picture, link and text fields are kept ahead of others before the cap is applied.
 */
export function splitRowFields(itemFields: ThemeFieldDefinition[]): {
  main: ThemeFieldDefinition[];
  more: ThemeFieldDefinition[];
} {
  const simple = itemFields.filter((f) => f.required || inferFieldLevel(f) === "simple");
  const advanced = itemFields.filter((f) => !(f.required || inferFieldLevel(f) === "simple"));
  const ordered = simple
    .map((f, i) => ({ f, i }))
    .sort((a, b) => rowPriority(a.f) - rowPriority(b.f) || a.i - b.i)
    .map((x) => x.f);
  const main = ordered.slice(0, MAX_VISIBLE_ROW_FIELDS);
  const overflow = ordered.slice(MAX_VISIBLE_ROW_FIELDS);
  const more = itemFields.filter((f) => overflow.includes(f) || advanced.includes(f));
  return { main: main.sort((a, b) => itemFields.indexOf(a) - itemFields.indexOf(b)), more };
}

/**
 * Splits a part's visible fields into the controls that show on open (at most `capacity`)
 * and the ones behind "More options". Required fields always show on open.
 */
export function splitPartFields(
  visible: ThemeFieldDefinition[],
  capacity: number = MAX_VISIBLE_PART_CONTROLS
): { main: ThemeFieldDefinition[]; more: ThemeFieldDefinition[] } {
  const simple = visible.filter((f) => f.required || inferFieldLevel(f) === "simple");
  const advanced = visible.filter((f) => !(f.required || inferFieldLevel(f) === "simple"));
  const head = simple.slice(0, Math.max(0, capacity));
  // A required field never goes behind "More options", even past the cap.
  const main = visible.filter((f) => head.includes(f) || (f.required && simple.includes(f)));
  const more = visible.filter((f) => !main.includes(f) && (advanced.includes(f) || simple.includes(f)));
  return { main, more };
}

/** Short fields that can sit side by side. Long links and long choice names stay in one column so nothing is cut. */
export const MAX_PAIR_OPTION_LENGTH = 14;
export function isPairableField(field: ThemeFieldDefinition): boolean {
  if (field.type === "color" || field.type === "number") return true;
  if (field.type === "select") {
    return (field.options ?? []).every((o) => o.label.length <= MAX_PAIR_OPTION_LENGTH);
  }
  return field.type === "text" && /button|btn|label|cta/i.test(field.key);
}

/** Two columns only on the desktop side panel (lg and up) and only when the panel itself is wide enough. Phones stay one column. */
export const TWO_COLUMN_MIN_PANEL_WIDTH = 320;
