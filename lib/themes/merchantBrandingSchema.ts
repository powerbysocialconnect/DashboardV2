import { isSafeAssetUrl } from "@/lib/safeAssetUrl";
import type {
  ThemeDefinition,
  ThemeFieldDefinition,
  ThemeFieldType,
  ThemeSectionConfigData,
  ThemeSectionDefinition,
} from "./types";

export const MERCHANT_EDITABLE_FIELD_TYPES = new Set<ThemeFieldType>([
  "text",
  "textarea",
  "richtext",
  "url",
  "image",
  "boolean",
  "repeater",
]);


export interface MerchantEditableSection {
  id: string;
  type: string;
  label: string;
  description?: string;
  supportsToggle: boolean;
  fields: ThemeFieldDefinition[];
}

function filterEditableFields(
  fields: ThemeFieldDefinition[],
  allowRepeater: boolean
): ThemeFieldDefinition[] {
  const result: ThemeFieldDefinition[] = [];
  for (const field of fields) {
    if (!MERCHANT_EDITABLE_FIELD_TYPES.has(field.type)) continue;
    if (field.type === "repeater") {
      if (!allowRepeater) continue;
      const itemFields = filterEditableFields(field.itemFields || [], false);
      if (itemFields.length === 0) continue;
      result.push({ ...field, itemFields });
      continue;
    }
    result.push(field);
  }
  return result;
}

export function getMerchantEditableSections(
  themeDef: ThemeDefinition
): MerchantEditableSection[] {
  const out: MerchantEditableSection[] = [];
  for (const section of themeDef.editableSections) {
    if (section.id === "header" || section.type === "header") continue;
    const fields = filterEditableFields(section.fields, true);
    const supportsToggle = section.supportsToggle !== false;
    if (!supportsToggle && fields.length === 0) continue;
    out.push({
      id: section.id,
      type: section.type,
      label: section.label,
      ...(section.description ? { description: section.description } : {}),
      supportsToggle,
      fields,
    });
  }
  return out;
}

export function themeHasHero(themeDef: ThemeDefinition): boolean {
  return themeDef.editableSections.some(
    (s) => s.id === "hero" || s.type === "hero"
  );
}

export function themeHasFooter(themeDef: ThemeDefinition): boolean {
  return themeDef.editableSections.some(
    (s) => s.id === "footer" || s.type === "footer"
  );
}

function collectImageKeys(fields: ThemeFieldDefinition[]): Set<string> {
  const keys = new Set<string>();
  for (const f of fields) {
    if (f.type === "image") {
      keys.add(f.key);
    } else if (f.type === "repeater" && f.itemFields) {
      for (const itemF of f.itemFields) {
        if (itemF.type === "image") {
          keys.add(`${f.key}__${itemF.key}`);
        }
      }
    }
  }
  return keys;
}

export function isAllowedAssetFieldForTheme(
  themeDef: ThemeDefinition,
  field: string
): boolean {
  if (field === "logo" || field === "favicon") return true;

  const sections = getMerchantEditableSections(themeDef);
  const heroSection = sections.find((s) => s.id === "hero" || s.type === "hero");

  if (field === "hero") {
    if (!heroSection) return false;
    const imageKeys = collectImageKeys(heroSection.fields);
    return (
      imageKeys.has("desktopImage") ||
      imageKeys.has("backgroundImage") ||
      imageKeys.has("image")
    );
  }

  if (field === "hero_mobile") {
    if (!heroSection) return false;
    return collectImageKeys(heroSection.fields).has("mobileImage");
  }

  if (field.startsWith("section__")) {
    const rest = field.slice("section__".length);
    for (const sec of sections) {
      const prefix = `${sec.id}__`;
      if (!rest.startsWith(prefix)) continue;
      const fieldPart = rest.slice(prefix.length);
      if (collectImageKeys(sec.fields).has(fieldPart)) {
        return true;
      }
    }
  }

  return false;
}

export function buildMerchantSectionValues(
  sections: MerchantEditableSection[],
  resolvedSections: Record<string, Record<string, unknown>>
): Record<string, Record<string, unknown>> {
  const result: Record<string, Record<string, unknown>> = {};
  for (const sec of sections) {
    const src = resolvedSections[sec.id] || {};
    const entry: Record<string, unknown> = {};
    if (sec.supportsToggle) {
      entry.enabled = src.enabled !== false;
    }
    for (const field of sec.fields) {
      if (field.type === "repeater") {
        entry[field.key] = Array.isArray(src[field.key]) ? src[field.key] : [];
      } else if (field.type === "boolean") {
        entry[field.key] = Boolean(src[field.key]);
      } else {
        entry[field.key] = src[field.key] ?? field.defaultValue ?? "";
      }
    }
    result[sec.id] = entry;
  }
  return result;
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, "").trim();
}

function sanitizeScalarInput(
  field: ThemeFieldDefinition,
  raw: unknown,
  sectionLabel: string
): { ok: true; value: unknown } | { ok: false; error: string } {
  switch (field.type) {
    case "text":
    case "textarea":
    case "richtext": {
      if (raw !== null && raw !== undefined && typeof raw !== "string") {
        return { ok: false, error: `"${field.label}" in ${sectionLabel} must be text` };
      }
      const cleaned = stripHtml(typeof raw === "string" ? raw : "");
      if (field.maxLength && cleaned.length > field.maxLength) {
        return {
          ok: false,
          error: `"${field.label}" in ${sectionLabel} exceeds ${field.maxLength} characters`,
        };
      }
      return { ok: true, value: cleaned };
    }
    case "url":
    case "image": {
      if (raw !== null && raw !== undefined && typeof raw !== "string") {
        return { ok: false, error: `"${field.label}" in ${sectionLabel} must be a URL` };
      }
      const trimmed = typeof raw === "string" ? raw.trim() : "";
      // Legacy La Famous default "#lfb-arrivals" was saved on older stalls before the default became "".
      // Normalise it back to "" so those stalls can save again without loosening URL safety elsewhere.
      if (field.type === "url" && field.key === "heroCtaLink" && trimmed === "#lfb-arrivals") {
        return { ok: true, value: "" };
      }
      if (trimmed && !isSafeAssetUrl(trimmed)) {
        return {
          ok: false,
          error: `"${field.label}" in ${sectionLabel} must start with / or http(s)://`,
        };
      }
      return { ok: true, value: trimmed };
    }
    case "boolean": {
      if (typeof raw !== "boolean") {
        return { ok: false, error: `"${field.label}" in ${sectionLabel} must be true or false` };
      }
      return { ok: true, value: raw };
    }
    default:
      return { ok: false, error: `Field "${field.key}" is not editable` };
  }
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/**
 * Repeater items are saved whole, so they can carry theme-defined keys that the
 * merchant form does not show (number / select / color). Keep those values only
 * when they are valid for the theme's own field definition.
 */
function sanitizeThemeItemInput(
  field: ThemeFieldDefinition,
  raw: unknown,
  sectionLabel: string
): { ok: true; value: unknown } | { ok: false; error: string } {
  switch (field.type) {
    case "number": {
      const n = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
      if (typeof n !== "number" || !Number.isFinite(n)) {
        return { ok: false, error: `"${field.label}" in ${sectionLabel} must be a number` };
      }
      if ((field.min !== undefined && n < field.min) || (field.max !== undefined && n > field.max)) {
        return { ok: false, error: `"${field.label}" in ${sectionLabel} is out of range` };
      }
      return { ok: true, value: n };
    }
    case "select": {
      const allowed = (field.options || []).map((o) => o.value);
      if (typeof raw !== "string" || !allowed.includes(raw)) {
        return { ok: false, error: `"${field.label}" in ${sectionLabel} has an unknown option` };
      }
      return { ok: true, value: raw };
    }
    case "category_pick": {
      if (raw !== null && raw !== undefined && typeof raw !== "string") {
        return { ok: false, error: `"${field.label}" in ${sectionLabel} must be a category ID` };
      }
      const cleaned = stripHtml(typeof raw === "string" ? raw : "").trim();
      if (cleaned.length > 120) {
        return { ok: false, error: `"${field.label}" in ${sectionLabel} is too long` };
      }
      return { ok: true, value: cleaned };
    }
    case "color": {
      const v = typeof raw === "string" ? raw.trim() : raw;
      if (typeof v !== "string" || (v !== "" && !HEX_COLOR_RE.test(v))) {
        return { ok: false, error: `"${field.label}" in ${sectionLabel} must be a hex colour` };
      }
      return { ok: true, value: v };
    }
    default:
      return sanitizeScalarInput(field, raw, sectionLabel);
  }
}

export function sanitizeAndValidateSectionUpdates(
  themeDef: ThemeDefinition,
  existingSections: Record<string, ThemeSectionConfigData>,
  incomingSections: Record<string, unknown>
):
  | { ok: true; sections: Record<string, ThemeSectionConfigData> }
  | { ok: false; error: string } {
  const editable = getMerchantEditableSections(themeDef);
  const editableById = new Map(editable.map((s) => [s.id, s]));
  const nextSections: Record<string, ThemeSectionConfigData> = { ...existingSections };

  for (const [sectionId, rawPatch] of Object.entries(incomingSections)) {
    const schema = editableById.get(sectionId);
    if (!schema) {
      return { ok: false, error: `Section "${sectionId}" is not editable for this theme` };
    }
    if (!rawPatch || typeof rawPatch !== "object" || Array.isArray(rawPatch)) {
      return { ok: false, error: `Invalid payload for section "${sectionId}"` };
    }

    const fieldByKey = new Map(schema.fields.map((f) => [f.key, f]));
    const prev = nextSections[sectionId] || {};
    const merged: ThemeSectionConfigData = { ...prev };

    for (const [key, val] of Object.entries(rawPatch as Record<string, unknown>)) {
      if (key === "enabled") {
        if (!schema.supportsToggle) {
          return { ok: false, error: `Section "${sectionId}" does not support toggling` };
        }
        if (typeof val !== "boolean") {
          return { ok: false, error: `"enabled" in "${sectionId}" must be a boolean` };
        }
        merged.enabled = val;
        continue;
      }

      if (sectionId === "hero" && key === "focalPoint") {
        // Ignore legacy focalPoint from older clients; storefront hero does not use it.
        continue;
      }

      const field = fieldByKey.get(key);
      if (!field) {
        return {
          ok: false,
          error: `Field "${key}" in section "${sectionId}" is not editable`,
        };
      }

      if (field.type === "repeater") {
        if (!Array.isArray(val)) {
          return { ok: false, error: `"${field.label}" in ${schema.label} must be a list` };
        }
        if (field.maxItems && val.length > field.maxItems) {
          return {
            ok: false,
            error: `"${field.label}" in ${schema.label} allows at most ${field.maxItems} items`,
          };
        }
        // Look item keys up in the theme's full definition (not only the merchant-visible subset).
        const fullField =
          themeDef.editableSections
            .find((s) => s.id === sectionId)
            ?.fields.find((f) => f.key === key) ?? field;
        const itemFieldByKey = new Map((fullField.itemFields || []).map((f) => [f.key, f]));
        const cleanedItems: Record<string, unknown>[] = [];
        for (let i = 0; i < val.length; i++) {
          const item = val[i];
          if (!item || typeof item !== "object" || Array.isArray(item)) {
            return { ok: false, error: `Invalid item #${i + 1} in "${field.label}"` };
          }
          const cleanedItem: Record<string, unknown> = {};
          for (const [itemKey, itemVal] of Object.entries(item as Record<string, unknown>)) {
            const itemField = itemFieldByKey.get(itemKey);
            if (!itemField) {
              return {
                ok: false,
                error: `Field "${itemKey}" in "${field.label}" is not editable`,
              };
            }
            const itemRes = sanitizeThemeItemInput(itemField, itemVal, `${schema.label} item #${i + 1}`);
            if (!itemRes.ok) return itemRes;
            cleanedItem[itemKey] = itemRes.value;
          }
          cleanedItems.push(cleanedItem);
        }
        merged[key] = cleanedItems;
      } else {
        const res = sanitizeScalarInput(field, val, schema.label);
        if (!res.ok) return res;
        merged[key] = res.value;
      }
    }

    nextSections[sectionId] = merged;
  }

  return { ok: true, sections: nextSections };
}
