import type { EditorPageType, ThemeDefinition, ThemeSectionDefinition } from "./types";

const PINNED_TOP_TYPES = new Set(["announcement_bar", "header"]);
const PINNED_BOTTOM_TYPES = new Set(["footer"]);

export function isSectionReorderable(
  section: Pick<ThemeSectionDefinition, "type" | "reorderable">
): boolean {
  if (section.reorderable === false) return false;
  return !PINNED_TOP_TYPES.has(section.type) && !PINNED_BOTTOM_TYPES.has(section.type);
}

/** Filters a section's fields (and repeater itemFields) to those shown on `page`. */
export function filterSectionFieldsForPage(
  section: ThemeSectionDefinition,
  page: EditorPageType
): ThemeSectionDefinition {
  const hasScoped = section.fields.some(
    (f) => f.pages || f.itemFields?.some((sub) => sub.pages)
  );
  if (!hasScoped) return section;
  return {
    ...section,
    fields: section.fields
      .filter((f) => !f.pages || f.pages.includes(page))
      .map((f) =>
        f.itemFields
          ? { ...f, itemFields: f.itemFields.filter((sub) => !sub.pages || sub.pages.includes(page)) }
          : f
      ),
  };
}

/**
 * Normalizes a requested section order for a theme definition.
 * - Pinned top sections (announcement_bar, header) stay at the top in schema order.
 * - Fixed body sections (`reorderable: false`) stay at their fixed schema positions.
 * - Reorderable body sections follow the requested order (valid, unique IDs only),
 *   with any omitted reorderable sections appended in schema order.
 * - Pinned bottom sections (footer) stay at the bottom in schema order.
 */
export function normalizeSectionOrder(
  themeDef: ThemeDefinition,
  requestedOrder?: unknown
): string[] {
  const topIds: string[] = [];
  const middleSections: ThemeSectionDefinition[] = [];
  const bottomIds: string[] = [];

  for (const s of themeDef.editableSections) {
    if (PINNED_TOP_TYPES.has(s.type)) {
      topIds.push(s.id);
    } else if (PINNED_BOTTOM_TYPES.has(s.type)) {
      bottomIds.push(s.id);
    } else {
      middleSections.push(s);
    }
  }

  const reorderableIds = middleSections.filter(isSectionReorderable).map((s) => s.id);
  const reorderableSet = new Set(reorderableIds);
  const orderedReorderable: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(requestedOrder)) {
    for (const raw of requestedOrder) {
      if (typeof raw !== "string") continue;
      if (reorderableSet.has(raw) && !seen.has(raw)) {
        orderedReorderable.push(raw);
        seen.add(raw);
      }
    }
  }

  for (const id of reorderableIds) {
    if (!seen.has(id)) {
      orderedReorderable.push(id);
    }
  }

  let nextReorderable = 0;
  const orderedMiddle = middleSections.map((s) =>
    isSectionReorderable(s) ? orderedReorderable[nextReorderable++] : s.id
  );

  return [...topIds, ...orderedMiddle, ...bottomIds];
}

/**
 * Returns themeDef.editableSections sorted according to a normalized sectionOrder.
 */
export function orderThemeSections(
  themeDef: ThemeDefinition,
  requestedOrder?: unknown
): ThemeSectionDefinition[] {
  const order = normalizeSectionOrder(themeDef, requestedOrder);
  const map = new Map(themeDef.editableSections.map((s) => [s.id, s]));
  return order.map((id) => map.get(id)).filter((s): s is ThemeSectionDefinition => Boolean(s));
}

/**
 * Extracts a persisted section order from theme_settings.sectionOrder or legacy homepage_layout.
 */
export function extractStoredSectionOrder(
  themeDef: ThemeDefinition,
  themeSettings?: unknown,
  homepageLayout?: unknown
): string[] {
  if (
    themeSettings &&
    typeof themeSettings === "object" &&
    Array.isArray((themeSettings as Record<string, unknown>).sectionOrder)
  ) {
    return normalizeSectionOrder(
      themeDef,
      (themeSettings as Record<string, unknown>).sectionOrder
    );
  }

  if (Array.isArray(homepageLayout) && homepageLayout.length > 0) {
    const derivedIds: string[] = [];
    for (const item of homepageLayout) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.id === "string") {
        derivedIds.push(rec.id);
      } else if (typeof rec.type === "string") {
        const match = themeDef.editableSections.find(
          (s) => s.type === rec.type && !derivedIds.includes(s.id)
        );
        if (match) derivedIds.push(match.id);
      }
    }
    if (derivedIds.length > 0) {
      return normalizeSectionOrder(themeDef, derivedIds);
    }
  }

  return normalizeSectionOrder(themeDef);
}
