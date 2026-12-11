/** Filters Velune sections on live stores so placeholder/empty sections never render without owner content. */
export function resolveVeluneRenderSection(
  section: Record<string, any>,
  opts: { isPreview: boolean; isSiteMode: boolean }
): Record<string, any> | null {
  if (!section || section.enabled === false) return null;
  const { isPreview, isSiteMode } = opts;

  if (!isPreview && !isSiteMode) {
    if (section.type === "newsletter" && !String(section.actionUrl || "").trim()) {
      return null;
    }
    if (section.type === "social_grid" || section.type === "social_gallery") {
      const hasImages = [1, 2, 3, 4, 5, 6].some((i) => Boolean(String(section[`image${i}`] || "").trim()));
      if (!hasImages) return null;
    }
    if (section.type === "collection_promo" || section.type === "promo_tiles") {
      const tiles = Array.isArray(section.tiles) ? section.tiles : [];
      const hasTileImages =
        tiles.some((t: any) => Boolean(String(t?.image || "").trim())) ||
        Boolean(String(section.tile1Image || "").trim()) ||
        Boolean(String(section.tile2Image || "").trim());
      if (!hasTileImages) return null;
    }
  }

  return section;
}
