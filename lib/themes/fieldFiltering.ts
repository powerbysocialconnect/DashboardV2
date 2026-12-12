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
  const idLower = `${section.id} ${section.type}`.toLowerCase();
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
