// Live stores hide a section only when it has no image left to show.
// Demo photos (for example under /themes/<code>/) stay visible on a live store
// until the owner replaces them; their words are made neutral by the live word filter
// (lib/themes/liveHonestWords.ts). Preview keeps everything so the layout can be seen.

function hasImage(value: unknown): boolean {
  return typeof value === "string" && value.trim() !== "";
}

/** Promo tiles on a live store keep every tile that has an image; a tile with no image is dropped. */
export function liveCollectionTiles<T extends { image?: unknown }>(
  tiles: T[],
  isPreview: boolean
): T[] {
  if (isPreview) return tiles;
  return tiles.filter((tile) => hasImage(tile?.image));
}

/** Social grid images in order, dropping empty slots. On live, an empty grid means the section is hidden. */
export function socialGridImages(candidates: unknown[], isPreview: boolean): string[] {
  return candidates.filter(hasImage) as string[];
}
