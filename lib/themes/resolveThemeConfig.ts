/**
 * PixeoCommerce — Theme config default resolution & merging
 *
 * Ensures every field has a value by merging:
 *  1. Schema defaults (from ThemeDefinition)
 *  2. Stored config (from store_theme_configs.theme_settings)
 *
 * Used by:
 *  - Admin theme editor (on load)
 *  - API GET response
 *  - Storefront rendering (safe config access)
 */

import { sanitizeConfirmedSamples } from "./sampleClaims";
import { cleanSectionStyle } from "./sectionColours";
import type {
  ThemeDefinition,
  ThemeFieldDefinition,
  ThemeSectionConfigData,
  ResolvedThemeConfig,
  ResolvedSectionConfig,
} from "./types";

/**
 * Validates a sibling photo override map (`{ [itemId]: url }`) identically on save and load.
 * Rejects protocol-relative `//` URLs and non-http(s) schemes.
 */
export function sanitizePhotoOverridesMap(raw: unknown): Record<string, string> {
  const cleanMap: Record<string, string> = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [id, url] of Object.entries(raw as Record<string, unknown>)) {
      const cleanId = id.trim();
      if (!cleanId || typeof url !== "string") continue;
      const cleanUrl = url.trim();
      if (
        cleanUrl &&
        ((cleanUrl.startsWith("/") && !cleanUrl.startsWith("//")) ||
          /^https?:\/\//i.test(cleanUrl))
      ) {
        cleanMap[cleanId] = cleanUrl;
      }
    }
  }
  return cleanMap;
}

// ─── Build complete default config from a theme schema ──────────────────────

function resolveFieldDefault(field: ThemeFieldDefinition, live = false, themeCode = ""): unknown {
  if (
    field.type === "repeater" ||
    field.type === "product_multi" ||
    field.type === "post_multi" ||
    field.type === "category_list"
  ) {
    return field.defaultValue ?? [];
  }
  if (field.type === "boolean") {
    return field.defaultValue ?? false;
  }
  if (field.type === "number") {
    return field.defaultValue ?? 0;
  }
  if (live && themeCode === "la-famous-boutique" && field.liveValue !== undefined) {
    return field.liveValue;
  }
  return field.defaultValue ?? "";
}

export function buildDefaultThemeConfig(
  themeDef: ThemeDefinition,
  options?: { live?: boolean }
): ResolvedThemeConfig {
  const live = Boolean(options?.live);
  const tokens: Record<string, unknown> = {};
  for (const token of themeDef.editableTokens || []) {
    tokens[token.key] = token.defaultValue ?? "";
  }

  const sections: Record<string, ResolvedSectionConfig> = {};
  for (const section of themeDef.editableSections) {
    const sectionData: ResolvedSectionConfig = {
      enabled: section.defaultEnabled !== false,
    };
    for (const field of section.fields) {
      sectionData[field.key] = resolveFieldDefault(field, live, themeDef.code);
    }
    sections[section.id] = sectionData;
  }

  return {
    themeCode: themeDef.code,
    version: themeDef.version,
    tokens,
    sections,
  };
}

// ─── Old untouched defaults (display only) ──────────────────────────────────

/**
 * Saved values that older theme builds stored as plain defaults, before the demo photos
 * and neutral headings were added. A saved item that matches exactly is still an untouched
 * default, so the storefront and the editor show today's demo photos and words for it.
 * Anything the owner changed (title, link, photo, heading, handle) is kept as saved.
 * Nothing here writes to the database.
 */
interface OldUntouchedPromoTile {
  title: string;
  buttonLabel: string;
  buttonLink: string;
}

const OLD_UNTOUCHED_DEFAULTS: Record<
  string,
  { promoTiles?: OldUntouchedPromoTile[]; galleryHeading?: string }
> = {
  motion: {
    promoTiles: [
      { title: "Collection 1", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
      { title: "Collection 2", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
    ],
    galleryHeading: "In the studio",
  },
};

function isBlankValue(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === "string" && value.trim() === "");
}

function isOldUntouchedTile(tile: unknown, old: OldUntouchedPromoTile): boolean {
  if (!tile || typeof tile !== "object") return false;
  const t = tile as Record<string, unknown>;
  return (
    isBlankValue(t.image) &&
    t.title === old.title &&
    t.buttonLabel === old.buttonLabel &&
    t.buttonLink === old.buttonLink
  );
}

function applyOldUntouchedDefaults(
  themeCode: string,
  sectionType: string,
  stored: Record<string, unknown>,
  merged: ResolvedSectionConfig,
  defaults: ResolvedSectionConfig
): ResolvedSectionConfig {
  const old = OLD_UNTOUCHED_DEFAULTS[themeCode];
  if (!old || stored.enabled === false) return merged;

  if (sectionType === "collection_promo" && old.promoTiles && Array.isArray(stored.tiles)) {
    const storedTiles = stored.tiles as unknown[];
    const defaultTiles = Array.isArray(defaults.tiles) ? (defaults.tiles as unknown[]) : [];
    const mergedTiles = Array.isArray(merged.tiles) ? [...(merged.tiles as unknown[])] : [];
    let changed = false;
    storedTiles.forEach((tile, index) => {
      const oldTile = old.promoTiles?.[index];
      const demoTile = defaultTiles[index];
      if (oldTile && demoTile && isOldUntouchedTile(tile, oldTile)) {
        mergedTiles[index] = demoTile;
        changed = true;
      }
    });
    return changed ? { ...merged, tiles: mergedTiles } : merged;
  }

  if (sectionType === "social_grid" && old.galleryHeading !== undefined) {
    const images = Array.from({ length: 12 }, (_, k) => `image${k + 1}`);
    const noPhotos = images.every((key) => isBlankValue(stored[key]));
    const untouched =
      stored.heading === old.galleryHeading &&
      isBlankValue(stored.instagramHandle) &&
      noPhotos;
    if (!untouched) return merged;
    const next: ResolvedSectionConfig = { ...merged, heading: defaults.heading };
    for (const key of images) {
      if (key in defaults) next[key] = defaults[key];
    }
    return next;
  }

  return merged;
}

// ─── Merge stored config over schema defaults ───────────────────────────────

export function mergeThemeConfigWithDefaults(
  themeDef: ThemeDefinition,
  stored: {
    tokens?: Record<string, unknown>;
    sections?: Record<string, ThemeSectionConfigData | Record<string, unknown>>;
  } | null | undefined
): ResolvedThemeConfig {
  const defaults = buildDefaultThemeConfig(themeDef);

  if (!stored) return defaults;

  const mergedTokens: Record<string, unknown> = { ...defaults.tokens };
  if (stored.tokens) {
    for (const [key, val] of Object.entries(stored.tokens)) {
      if (key in mergedTokens && val !== undefined && val !== null) {
        mergedTokens[key] = val;
      }
    }
  }

  const mergedSections: Record<string, ResolvedSectionConfig> = {};
  for (const sectionDef of themeDef.editableSections) {
    const defaultSection = defaults.sections[sectionDef.id];
    const storedSection = stored.sections?.[sectionDef.id];

    if (!storedSection) {
      mergedSections[sectionDef.id] = defaultSection;
      continue;
    }

    const merged: ResolvedSectionConfig = { ...defaultSection };

    if (typeof storedSection.enabled === "boolean") {
      merged.enabled = storedSection.enabled;
    }

    for (const field of sectionDef.fields) {
      const storedVal = (storedSection as Record<string, unknown>)[field.key];
      if (storedVal !== undefined && storedVal !== null) {
        merged[field.key] = storedVal;
      }
      if (field.photoOverrideKey) {
        const rawOverrides = (storedSection as Record<string, unknown>)[field.photoOverrideKey];
        if (rawOverrides !== undefined && rawOverrides !== null) {
          merged[field.photoOverrideKey] = sanitizePhotoOverridesMap(rawOverrides);
        }
      }
    }

    const withDemoDefaults = applyOldUntouchedDefaults(
      themeDef.code,
      String(sectionDef.type),
      storedSection as Record<string, unknown>,
      merged,
      defaultSection
    );
    Object.assign(merged, withDemoDefaults);

    const validConfirmed = sanitizeConfirmedSamples(
      String(sectionDef.type),
      (storedSection as Record<string, unknown>)._confirmedSamples,
      merged,
      new Set(sectionDef.fields.map((f) => f.key))
    );
    if (validConfirmed.length > 0) {
      merged._confirmedSamples = validConfirmed;
    }

    const cleanStyle = cleanSectionStyle((storedSection as Record<string, unknown>).sectionStyle);
    if (cleanStyle) {
      merged.sectionStyle = cleanStyle;
    }

    if (sectionDef.type === "announcement_bar") {
      const raw = storedSection as Record<string, unknown>;
      if (!merged.text && typeof raw.title === "string" && raw.title) {
        merged.text = raw.title;
      }
      if (!merged.linkLabel && typeof raw.ctaLabel === "string" && raw.ctaLabel) {
        merged.linkLabel = raw.ctaLabel;
      }
      if (!merged.linkUrl && typeof raw.ctaUrl === "string" && raw.ctaUrl) {
        merged.linkUrl = raw.ctaUrl;
      }
    }

    mergedSections[sectionDef.id] = merged;
  }

  return {
    themeCode: themeDef.code,
    version: themeDef.version,
    tokens: mergedTokens,
    sections: mergedSections,
  };
}

/**
 * Resolve a specific section's config by id.
 * Returns a flat record with all fields filled in (defaults + stored overrides).
 * Useful for storefront rendering of a single section.
 */
export function resolveSectionConfig(
  themeDef: ThemeDefinition,
  sectionId: string,
  storedSections?: Record<string, Record<string, unknown>>
): ResolvedSectionConfig | null {
  const sectionDef = themeDef.editableSections.find((s) => s.id === sectionId);
  if (!sectionDef) return null;

  const resolved: ResolvedSectionConfig = {
    enabled: sectionDef.defaultEnabled !== false,
  };

  for (const field of sectionDef.fields) {
    resolved[field.key] = resolveFieldDefault(field);
  }

  const stored = storedSections?.[sectionId];
  if (stored) {
    if (typeof stored.enabled === "boolean") resolved.enabled = stored.enabled;
    for (const field of sectionDef.fields) {
      if (stored[field.key] !== undefined && stored[field.key] !== null) {
        resolved[field.key] = stored[field.key];
      }
      if (field.photoOverrideKey) {
        const rawOverrides = stored[field.photoOverrideKey];
        if (rawOverrides !== undefined && rawOverrides !== null) {
          resolved[field.photoOverrideKey] = sanitizePhotoOverridesMap(rawOverrides);
        }
      }
    }
    const validConfirmed = sanitizeConfirmedSamples(
      String(sectionDef.type),
      stored._confirmedSamples,
      resolved,
      new Set(sectionDef.fields.map((f) => f.key))
    );
    if (validConfirmed.length > 0) {
      resolved._confirmedSamples = validConfirmed;
    }
    const cleanStyle = cleanSectionStyle(stored.sectionStyle);
    if (cleanStyle) {
      resolved.sectionStyle = cleanStyle;
    }
  }

  return resolved;
}
