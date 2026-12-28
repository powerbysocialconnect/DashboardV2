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

/**
 * The same wording for a whole written message (an email) on a store that was a stall. Tags, links
 * and everything in `keep` (names, item titles, messages people typed) are left exactly as they are.
 */
export function storeWording(value: string, keep: (string | null | undefined)[] = []): string {
  const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapeHtml = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const kept = keep
    .flatMap((k) => (k ? [k, escapeHtml(k)] : []))
    .sort((a, b) => b.length - a.length)
    .map(escapeRe);
  const skip = new RegExp(`(${["<[^>]*>", "https?://[^\\s<\"]+", ...kept].join("|")})`);
  const say = siteWords(true);
  return value
    .split(skip)
    .map((part, i) => (i % 2 ? part : say(part)))
    .join("");
}
