/**
 * A stall that moved to a store plan keeps its stall theme, so our own fixed labels say "store"
 * from then on. Words the owner typed are never changed, and a real stall keeps "stall".
 */
export function siteWords(upgraded: boolean) {
  /** `label` is our own wording. `typed` is the saved setting, where the owner can change that line. */
  return (label: string, typed?: unknown): string => {
    if (typeof typed === "string" && typed.trim() !== label) return typed.trim();
    if (!upgraded) return label;
    return label.replace(/\bstall(?=s?\b)/g, "store").replace(/\bStall(?=s?\b)/g, "Store");
  };
}
