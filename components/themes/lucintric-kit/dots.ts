import { swatchColour } from "@/components/themes/repvale-kit/swatches";
import { list, str, type KitSection } from "@/components/themes/shop-kit/shared";

/** The colour of a dot: the product's own, then the owner's "Colour dots" rows, then a common name. */
export function dotColour(name: string, ownerRows: unknown, productSwatches?: unknown): string {
  const rows = list(ownerRows).map((row: KitSection) => ({ name: str(row.name), colour: str(row.colour) }));
  return swatchColour(name, rows, productSwatches);
}
