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

const SAFE_URL_RE = /^(\/(?!\/)[^\s]*|https?:\/\/[^\s]+)$/;
const FOCAL_POINT_RE = /^\d{1,3}%\s+\d{1,3}%$/;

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
  if (field === "logo") return true;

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
    if (
      sec.id === "hero" &&
      typeof src.focalPoint === "string" &&
      FOCAL_POINT_RE.test(src.focalPoint)
    ) {
      entry.focalPoint = src.focalPoint;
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
      if (trimmed && !SAFE_URL_RE.test(trimmed)) {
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
        if (typeof val !== "string" || !FOCAL_POINT_RE.test(val)) {
          return { ok: false, error: "Invalid hero focalPoint" };
        }
        merged.focalPoint = val;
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
        const itemFieldByKey = new Map((field.itemFields || []).map((f) => [f.key, f]));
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
            const itemRes = sanitizeScalarInput(itemField, itemVal, `${schema.label} item #${i + 1}`);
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
