// Live stores hide a section only when it has no image left to show.
// Demo photos (for example under /themes/<code>/) stay visible on a live store
// until the owner replaces them; their words are made neutral by the live word filter
// (lib/themes/liveHonestWords.ts). Preview keeps everything so the layout can be seen.

function hasImage(value: unknown): boolean {
  return typeof value === "string" && value.trim() !== "";
}

// Placeholder titles that come from theme defaults, not from the owner.
const PLACEHOLDER_TILE_TITLES = new Set([
  "collection1",
  "collection2",
  "newarrivals",
  "shopall",
  "shopnow",
]);

/** An owner title is any title that is not a placeholder from a theme default. */
export function hasOwnerTileTitle(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const key = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  return key !== "" && !PLACEHOLDER_TILE_TITLES.has(key);
}

/**
 * Promo tiles on a live store keep a tile that has a photo or an owner-written title.
 * A tile with neither is hidden. Preview keeps every tile so the owner can add a photo.
 */
export function liveCollectionTiles<T extends { image?: unknown; title?: unknown }>(
  tiles: T[],
  isPreview: boolean
): T[] {
  if (isPreview) return tiles;
  return tiles.filter((tile) => hasImage(tile?.image) || hasOwnerTileTitle(tile?.title));
}

/** Social grid images in order, dropping empty slots. On live, an empty grid means the section is hidden. */
export function socialGridImages(candidates: unknown[], isPreview: boolean): string[] {
  return candidates.filter(hasImage) as string[];
}
