/**
 * PixeoCommerce — Schema-based theme config validation
 *
 * Validates incoming theme config payloads against the theme's schema.
 * Used in the admin PUT API route to reject bad data server-side.
 */

import { sanitizeConfirmedSamples } from "./sampleClaims";
import { cleanSectionStyle, validateSectionStyle } from "./sectionColours";
import { sanitizePhotoOverridesMap } from "./resolveThemeConfig";
import { isSafeAssetUrl } from "@/lib/safeAssetUrl";
import { isSafeLinkUrl, isStructuredLinkValue, normalizeLinkValue } from "@/lib/themes/linkValue";
import type {
  ThemeDefinition,
  ThemeFieldDefinition,
  ThemeTokenDefinition,
  ThemeSectionConfigData,
} from "./types";

// ─── Validation result ───────────────────────────────────────────────────────

export interface ValidationError {
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  sanitized: {
    tokens: Record<string, unknown>;
    sections: Record<string, ThemeSectionConfigData>;
  };
}

// ─── Field-level validators ──────────────────────────────────────────────────

export const HEX_COLOR_RE = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;
export const PC_VAR_COLOR_RE = /^var\(--pc-[a-z0-9-]+\)$/i;
const CSS_COLOR_FN_RE = /^(rgb|rgba|hsl|hsla|color-mix)\([^;{}]+\)$/i;

export function isValidCssColor(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return (
    HEX_COLOR_RE.test(trimmed) ||
    CSS_COLOR_FN_RE.test(trimmed) ||
    trimmed === "transparent" ||
    trimmed === "currentColor" ||
    /^var\(--pc-[a-z0-9-]+\)$/i.test(trimmed)
  );
}

function isNonEmpty(v: unknown): boolean {
  return v !== undefined && v !== null && v !== "";
}

function validateScalarField(
  field: ThemeFieldDefinition,
  value: unknown,
  path: string,
  errors: ValidationError[]
): unknown {
  if (field.required && !isNonEmpty(value)) {
    errors.push({ path, message: `Required field "${field.label}" is missing` });
    return value;
  }

  if (!isNonEmpty(value)) return value;

  switch (field.type) {
    case "text":
    case "textarea":
    case "richtext":
    case "font": {
      if (typeof value !== "string") {
        errors.push({ path, message: `"${field.label}" must be a string` });
        return undefined;
      }
      if (field.maxLength && value.length > field.maxLength) {
        errors.push({ path, message: `"${field.label}" exceeds max length of ${field.maxLength}` });
      }
      if (field.minLength && value.length < field.minLength) {
        errors.push({ path, message: `"${field.label}" is shorter than min length of ${field.minLength}` });
      }
      return value;
    }

    case "image": {
      if (typeof value !== "string") {
        errors.push({ path, message: `"${field.label}" must be a string URL` });
        return undefined;
      }
      if (value.length > 0 && !isSafeAssetUrl(value)) {
        errors.push({ path, message: `"${field.label}" is not a valid URL (must start with / or http)` });
        return undefined;
      }
      return value;
    }

    case "url": {
      if (typeof value === "string") {
        if (value.length > 0 && !isSafeLinkUrl(value) && !isSafeAssetUrl(value)) {
          errors.push({ path, message: `"${field.label}" is not a valid URL (must start with / or https://)` });
          return undefined;
        }
        return value;
      }
      if (isStructuredLinkValue(value)) {
        const trimmedUrl = value.url.trim();
        if (trimmedUrl.length > 0 && !isSafeLinkUrl(trimmedUrl)) {
          errors.push({ path, message: `"${field.label}" is not a valid URL (must start with / or https://)` });
          return undefined;
        }
        return normalizeLinkValue(value);
      }
      errors.push({ path, message: `"${field.label}" must be a string URL or link reference` });
      return undefined;
    }

    case "number": {
      const num = typeof value === "number" ? value : Number(value);
      if (isNaN(num)) {
        errors.push({ path, message: `"${field.label}" must be a number` });
        return undefined;
      }
      if (field.min !== undefined && num < field.min) {
        errors.push({ path, message: `"${field.label}" must be >= ${field.min}` });
      }
      if (field.max !== undefined && num > field.max) {
        errors.push({ path, message: `"${field.label}" must be <= ${field.max}` });
      }
      return num;
    }

    case "boolean": {
      if (typeof value !== "boolean") {
        if (value === "true") return true;
        if (value === "false") return false;
        errors.push({ path, message: `"${field.label}" must be a boolean` });
        return undefined;
      }
      return value;
    }

    case "color": {
      if (typeof value !== "string") {
        errors.push({ path, message: `"${field.label}" must be a color string` });
        return undefined;
      }
      // Hex, or an automatic theme colour such as var(--pc-accent).
      if (value.length > 0 && !HEX_COLOR_RE.test(value) && !PC_VAR_COLOR_RE.test(value)) {
        errors.push({ path, message: `"${field.label}" is not a valid hex color` });
      }
      return value;
    }

    case "select": {
      const allowed = (field.options || []).map((o) => o.value);
      if (!allowed.includes(String(value))) {
        errors.push({
          path,
          message: `"${field.label}" value "${value}" is not one of [${allowed.join(", ")}]`,
        });
        return undefined;
      }
      return String(value);
    }

    case "category":
    case "category_link":
    case "category_pick": {
      if (typeof value !== "string") {
        errors.push({ path, message: `"${field.label}" must be a category id string` });
        return undefined;
      }
      return value;
    }

    case "category_list": {
      if (!Array.isArray(value)) {
        errors.push({ path, message: `"${field.label}" must be an array of category ids` });
        return [];
      }
      const ids = value.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
      if (ids.length !== value.length) {
        errors.push({ path, message: `"${field.label}" contains invalid category ids` });
      }
      const cap = field.maxItems ?? field.max ?? 50;
      return Array.from(new Set(ids)).slice(0, cap);
    }

    case "product_pick": {
      if (typeof value !== "string") {
        errors.push({ path, message: `"${field.label}" must be a product id string` });
        return undefined;
      }
      return value;
    }

    case "product_multi": {
      const rawList = Array.isArray(value)
        ? value
        : typeof value === "string"
          ? value.split(",").map((s) => s.trim()).filter(Boolean)
          : null;
      if (!rawList) {
        errors.push({ path, message: `\"${field.label}\" must be an array of product ids` });
        return [];
      }
      const nonEmpty = rawList
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .map((v) => v.trim());
      if (Array.isArray(value) && nonEmpty.length !== value.length) {
        errors.push({ path, message: `\"${field.label}\" contains invalid product ids` });
      }
      const validIds = Array.from(new Set(nonEmpty));
      return typeof field.max === "number" && field.max > 0
        ? validIds.slice(0, field.max)
        : validIds;
    }

    case "post_multi": {
      if (!Array.isArray(value)) {
        errors.push({ path, message: `"${field.label}" must be an array of post ids` });
        return [];
      }
      const ids = value.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
      if (ids.length !== value.length) {
        errors.push({ path, message: `"${field.label}" contains invalid post ids` });
      }
      return Array.from(new Set(ids)).slice(0, field.max ?? 12);
    }

    case "repeater": {
      if (!Array.isArray(value)) {
        errors.push({ path, message: `"${field.label}" must be an array` });
        return [];
      }
      if (field.maxItems && value.length > field.maxItems) {
        errors.push({ path, message: `"${field.label}" exceeds max ${field.maxItems} items` });
      }
      if (!field.itemFields || field.itemFields.length === 0) return value;

      const itemFieldMap = new Map(field.itemFields.map((f) => [f.key, f]));
      return value.map((item, idx) => {
        if (typeof item !== "object" || item === null) {
          errors.push({ path: `${path}[${idx}]`, message: "Item must be an object" });
          return {};
        }
        const sanitizedItem: Record<string, unknown> = {};
        const record = item as Record<string, unknown>;

        for (const [key, subField] of itemFieldMap) {
          if (key in record) {
            sanitizedItem[key] = validateScalarField(
              subField,
              record[key],
              `${path}[${idx}].${key}`,
              errors
            );
          }
        }
        return sanitizedItem;
      });
    }

    default:
      return value;
  }
}

// ─── Token validation ────────────────────────────────────────────────────────

function validateTokens(
  tokenDefs: ThemeTokenDefinition[],
  tokens: Record<string, unknown>,
  errors: ValidationError[]
): Record<string, unknown> {
  const tokenKeySet = new Set(tokenDefs.map((t) => t.key));
  const sanitized: Record<string, unknown> = {};

  for (const key of Object.keys(tokens)) {
    if (!tokenKeySet.has(key)) {
      errors.push({ path: `tokens.${key}`, message: `Unknown token "${key}"` });
      continue;
    }

    const def = tokenDefs.find((t) => t.key === key)!;
    const val = tokens[key];

    if (def.type === "color" && typeof val === "string" && val.length > 0) {
      if (!isValidCssColor(val)) {
        errors.push({ path: `tokens.${key}`, message: `Token "${def.label}" is not a valid CSS color` });
        continue;
      }
    }

    if (typeof val !== "string" && val !== undefined) {
      errors.push({ path: `tokens.${key}`, message: `Token "${def.label}" must be a string` });
      continue;
    }

    if (typeof val === "string" && val.length > 0) {
      const allowedOptions =
        def.options && def.options.length > 0
          ? def.options.map((o) => o.value)
          : def.key === "buttonStyle"
            ? ["solid", "outline", "pill"]
            : null;
      if (allowedOptions && !allowedOptions.includes(val)) {
        errors.push({
          path: `tokens.${key}`,
          message: `Token "${def.label}" value "${val}" is not one of [${allowedOptions.join(", ")}]`,
        });
        continue;
      }
    }

    sanitized[key] = val;
  }

  return sanitized;
}

// ─── Section validation ──────────────────────────────────────────────────────

function validateSections(
  sectionDefs: { id: string; type?: string; fields: ThemeFieldDefinition[] }[],
  sections: Record<string, Record<string, unknown>>,
  errors: ValidationError[]
): Record<string, ThemeSectionConfigData> {
  const sectionIdSet = new Set(sectionDefs.map((s) => s.id));
  const sanitized: Record<string, ThemeSectionConfigData> = {};

  for (const sectionId of Object.keys(sections)) {
    if (!sectionIdSet.has(sectionId)) {
      errors.push({ path: `sections.${sectionId}`, message: `Unknown section "${sectionId}"` });
      continue;
    }

    const sectionDef = sectionDefs.find((s) => s.id === sectionId)!;
    const sectionData = sections[sectionId];
    const fieldKeySet = new Set(sectionDef.fields.map((f) => f.key));
    const photoOverrideKeySet = new Set(
      sectionDef.fields
        .map((f) => f.photoOverrideKey)
        .filter((k): k is string => typeof k === "string" && k.length > 0)
    );
    fieldKeySet.add("enabled");

    const sanitizedSection: ThemeSectionConfigData = {};

    for (const [key, val] of Object.entries(sectionData)) {
      if (key === "enabled") {
        sanitizedSection.enabled =
          typeof val === "boolean" ? val : val === "true" ? true : val === "false" ? false : true;
        continue;
      }

      if (key === "_confirmedSamples") {
        // Claim fields (offers, delivery/returns, press, brands, reviews...) can never be
        // confirmed: a saved entry for one of them is dropped here.
        const valid = sanitizeConfirmedSamples(
          String(sectionDef.type ?? sectionId),
          val,
          sectionData,
          fieldKeySet
        );
        if (valid.length > 0) {
          sanitizedSection._confirmedSamples = valid;
        }
        continue;
      }

      if (key === "sectionStyle") {
        const cleanStyle = validateSectionStyle(
          val,
          `sections.${sectionId}.sectionStyle`,
          errors
        );
        if (cleanStyle) {
          sanitizedSection.sectionStyle = cleanStyle;
        }
        continue;
      }

      if (photoOverrideKeySet.has(key)) {
        sanitizedSection[key] = sanitizePhotoOverridesMap(val);
        continue;
      }

      // Silently drop retired La Famous keys so existing saved stalls never fail validation.
      // Only where the theme no longer declares the field: other themes still offer it.
      const RETIRED_SECTION_KEYS: Record<string, Set<string>> = {
        announcement_bar: new Set(["linkLabel", "linkUrl"]),
        irl_looks: new Set(["look1ProductId", "look2ProductId", "look3ProductId", "look4ProductId"]),
      };
      if (!fieldKeySet.has(key) && RETIRED_SECTION_KEYS[sectionId]?.has(key)) {
        continue;
      }

      if (!fieldKeySet.has(key)) {
        errors.push({
          path: `sections.${sectionId}.${key}`,
          message: `Unknown field "${key}" in section "${sectionId}"`,
        });
        continue;
      }

      const fieldDef = sectionDef.fields.find((f) => f.key === key)!;
      sanitizedSection[key] = validateScalarField(
        fieldDef,
        val,
        `sections.${sectionId}.${key}`,
        errors
      );
    }

    sanitized[sectionId] = sanitizedSection;
  }

  return sanitized;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export function validateThemeConfig(
  themeDef: ThemeDefinition,
  payload: {
    tokens?: Record<string, unknown>;
    sections?: Record<string, Record<string, unknown>>;
  }
): ValidationResult {
  const errors: ValidationError[] = [];

  const sanitizedTokens = validateTokens(
    themeDef.editableTokens || [],
    payload.tokens || {},
    errors
  );

  const sanitizedSections = validateSections(
    themeDef.editableSections,
    payload.sections || {},
    errors
  );

  return {
    valid: errors.length === 0,
    errors,
    sanitized: {
      tokens: sanitizedTokens,
      sections: sanitizedSections,
    },
  };
}

/**
 * Utility: returns all valid field paths for a theme definition.
 * Useful for debugging and auditing.
 */
export function getAllowedFieldPaths(themeDef: ThemeDefinition): string[] {
  const paths: string[] = [];
  for (const token of themeDef.editableTokens || []) {
    paths.push(`tokens.${token.key}`);
  }
  for (const section of themeDef.editableSections) {
    paths.push(`sections.${section.id}.enabled`);
    paths.push(`sections.${section.id}.sectionStyle.backgroundColor`);
    paths.push(`sections.${section.id}.sectionStyle.textColor`);
    for (const field of section.fields) {
      paths.push(`sections.${section.id}.${field.key}`);
    }
  }
  return paths;
}

/**
 * Sanitize stored config against the current schema.
 * Strips any keys that no longer exist in the active schema version.
 * Returns a clean config safe for use.
 */
export function sanitizeStoredConfig(
  themeDef: ThemeDefinition,
  stored: {
    tokens?: Record<string, unknown>;
    sections?: Record<string, Record<string, unknown>>;
  }
): { tokens: Record<string, unknown>; sections: Record<string, ThemeSectionConfigData> } {
  const tokenKeys = new Set((themeDef.editableTokens || []).map((t) => t.key));
  const rawTokens = stored.tokens || {};
  const cleanTokens: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawTokens)) {
    if (tokenKeys.has(k)) cleanTokens[k] = v;
  }
  // Migration-free v2 -> v3 token bridge at read time
  const legacyToNew: Record<string, string> = {
    primaryColor: "text",
    accentColor: "accent",
    backgroundColor: "background",
  };
  for (const [legacyKey, newKey] of Object.entries(legacyToNew)) {
    if (
      rawTokens[legacyKey] !== undefined &&
      cleanTokens[newKey] === undefined &&
      tokenKeys.has(newKey)
    ) {
      cleanTokens[newKey] = rawTokens[legacyKey];
    }
  }

  const sectionMap = new Map(
    themeDef.editableSections.map((s) => [s.id, new Set(s.fields.map((f) => f.key))])
  );
  const sectionPhotoOverrideKeys = new Map(
    themeDef.editableSections.map((s) => [
      s.id,
      new Set(
        s.fields
          .map((f) => f.photoOverrideKey)
          .filter((k): k is string => typeof k === "string" && k.length > 0)
      ),
    ])
  );
  const sectionTypes = new Map(themeDef.editableSections.map((s) => [s.id, String(s.type)]));
  const cleanSections: Record<string, ThemeSectionConfigData> = {};
  for (const [sectionId, sectionData] of Object.entries(stored.sections || {})) {
    const fieldKeys = sectionMap.get(sectionId);
    if (!fieldKeys) continue;
    const overrideKeys = sectionPhotoOverrideKeys.get(sectionId);
    const clean: ThemeSectionConfigData = {};
    for (const [k, v] of Object.entries(sectionData as Record<string, unknown>)) {
      if (k === "enabled" || fieldKeys.has(k)) {
        clean[k] = v;
      } else if (overrideKeys?.has(k)) {
        clean[k] = sanitizePhotoOverridesMap(v);
      } else if (k === "sectionStyle") {
        const cleanStyle = cleanSectionStyle(v);
        if (cleanStyle) clean.sectionStyle = cleanStyle;
      } else if (k === "_confirmedSamples") {
        const valid = sanitizeConfirmedSamples(
          sectionTypes.get(sectionId) ?? sectionId,
          v,
          sectionData as Record<string, unknown>,
          fieldKeys
        );
        if (valid.length > 0) clean._confirmedSamples = valid;
      }
    }
    cleanSections[sectionId] = clean;
  }

  return { tokens: cleanTokens, sections: cleanSections };
}
