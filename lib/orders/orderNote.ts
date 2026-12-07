/**
 * Shopper order notes ("delivery instructions or a gift note"), Shopify-style.
 * Plain text only: no HTML is ever rendered from it (React escapes it, emails escape it).
 */

/** Stripe metadata values are capped at 500 characters, so the note fits in one key. */
export const ORDER_NOTE_MAX = 500;

/**
 * Trim, drop control characters (keeps line breaks), collapse long runs of blank lines and
 * cap at ORDER_NOTE_MAX characters. Returns null when nothing is left.
 */
export function normalizeOrderNote(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!clean) return null;
  // Cap by UTF-16 length (how Stripe counts) without splitting an emoji in half.
  let out = "";
  for (const ch of clean) {
    if (out.length + ch.length > ORDER_NOTE_MAX) break;
    out += ch;
  }
  return out.trim() || null;
}

/**
 * Whether the cart shows the note box: the owner's choice in Settings wins; NULL follows the theme.
 */
export function orderNotesEnabled(storeSetting: boolean | null | undefined, themeDefault: boolean | null | undefined): boolean {
  if (typeof storeSetting === "boolean") return storeSetting;
  return themeDefault !== false;
}
