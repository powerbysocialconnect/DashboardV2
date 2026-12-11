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

/** True when the store shows fewer products than the owner has hand-picked. */
export function pickedCountExceedsLimit(pickedCount: number, limit: number | null | undefined): boolean {
  return typeof limit === "number" && Number.isFinite(limit) && limit > 0 && pickedCount > limit;
}
