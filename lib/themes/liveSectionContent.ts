// Live stores never show sample placeholders. Preview may show samples so
// merchants can see the layout before they upload real images.

function hasImage(value: unknown): boolean {
  return typeof value === "string" && value.trim() !== "";
}

/** Promo tiles on a live store keep only tiles with an owner-uploaded image. */
export function liveCollectionTiles<T extends { image?: unknown }>(
  tiles: T[],
  isPreview: boolean
): T[] {
  if (isPreview) return tiles;
  return tiles.filter((tile) => hasImage(tile?.image));
}

/** Social grid images in order. On live, an empty grid means the section is hidden. */
export function socialGridImages(candidates: unknown[], isPreview: boolean): string[] {
  const images = candidates.filter(hasImage) as string[];
  if (!isPreview && images.length === 0) return [];
  return images;
}
