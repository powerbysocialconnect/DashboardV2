// Live stores never show sample placeholders. Preview may show samples so
// merchants can see the layout before they upload real images.
//
// Theme sample images ship inside the theme bundle under /themes/<code>/...
// Owner uploads never live there, so on a live store those paths count as samples.

const THEME_SAMPLE_PREFIX = "/themes/";

function hasImage(value: unknown): boolean {
  return typeof value === "string" && value.trim() !== "";
}

function isOwnerImage(value: unknown): boolean {
  if (!hasImage(value)) return false;
  return !(value as string).trim().startsWith(THEME_SAMPLE_PREFIX);
}

/** Promo tiles on a live store keep only tiles with an owner-uploaded image. */
export function liveCollectionTiles<T extends { image?: unknown }>(
  tiles: T[],
  isPreview: boolean
): T[] {
  if (isPreview) return tiles;
  return tiles.filter((tile) => isOwnerImage(tile?.image));
}

/** Social grid images in order. On live, an empty grid means the section is hidden. */
export function socialGridImages(candidates: unknown[], isPreview: boolean): string[] {
  if (isPreview) return candidates.filter(hasImage) as string[];
  return candidates.filter(isOwnerImage) as string[];
}
