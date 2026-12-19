/**
 * Pure list helpers for the hand-picked product list. Each returns a new array and
 * never mutates the input, so the editor can pass the result straight to onChange.
 */

/** Append an id unless it is already chosen. */
export function addProductId(ids: string[], id: string): string[] {
  return ids.includes(id) ? [...ids] : [...ids, id];
}

/** Remove an id. Unknown ids leave the list unchanged. */
export function removeProductId(ids: string[], id: string): string[] {
  return ids.filter((existing) => existing !== id);
}

/**
 * Move the item at `index` one place up (-1) or down (+1). Out-of-range moves
 * return an unchanged copy, so the first row cannot move up and the last cannot move down.
 */
export function moveProductId(ids: string[], index: number, direction: -1 | 1): string[] {
  const target = index + direction;
  if (index < 0 || index >= ids.length || target < 0 || target >= ids.length) {
    return [...ids];
  }
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Drag-reorder: move the item at `from` to `to`, returning a new array. */
export function reorderProductIds(ids: string[], from: number, to: number): string[] {
  if (from === to || from < 0 || from >= ids.length || to < 0 || to >= ids.length) {
    return [...ids];
  }
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** True when the store shows fewer products than the owner has hand-picked. */
export function pickedCountExceedsLimit(pickedCount: number, limit: number | null | undefined): boolean {
  return typeof limit === "number" && Number.isFinite(limit) && limit > 0 && pickedCount > limit;
}

/**
 * The price a picker row shows. A product with active variants shows the lowest
 * variant price as "from"; otherwise the product's own price. Null when there is no price.
 */
export function pickerPrice(product: {
  price?: number | null;
  product_variants?: Array<{ price?: number | null; active?: boolean | null }> | null;
}): { amount: number; from: boolean } | null {
  const activeVariants = (product.product_variants ?? []).filter((v) => v && v.active !== false);
  if (activeVariants.length > 0) {
    // A variant without its own price uses the product price, as checkout does.
    const prices = activeVariants
      .map((v) => (typeof v.price === "number" && Number.isFinite(v.price) ? v.price : product.price))
      .filter((p): p is number => typeof p === "number" && Number.isFinite(p));
    if (prices.length > 0) return { amount: Math.min(...prices), from: true };
  }
  return typeof product.price === "number" && Number.isFinite(product.price)
    ? { amount: product.price, from: false }
    : null;
}

/**
 * Selected ids the picker still has to look up: not already known, and not yet
 * settled (a lookup that finished without finding them is not asked again).
 */
export function missingPickerIds(
  selectedIds: string[],
  isKnown: (id: string) => boolean,
  settledIds: ReadonlySet<string>
): string[] {
  const seen = new Set<string>();
  const missing: string[] = [];
  for (const id of selectedIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    if (!isKnown(id) && !settledIds.has(id)) missing.push(id);
  }
  return missing;
}
