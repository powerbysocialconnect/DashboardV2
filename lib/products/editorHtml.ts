/**
 * Turning stored product HTML into HTML the rich-text editor can open.
 * The sanitiser keeps YouTube iframes but drops TipTap's `div[data-youtube-video]` wrapper,
 * and the YouTube node only parses iframes inside that wrapper, so put it back first.
 */
import { looksLikeHtml, sanitizeProductHtml } from "./sanitizeProductHtml";

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Plain-text descriptions become paragraphs so the editor can open them. */
export function plainTextToHtml(value: string): string {
  if (!value) return "";
  if (looksLikeHtml(value)) return value;
  return value
    .split(/\r?\n\s*\r?\n|\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
}

/** Wrap each (already sanitised, so YouTube no-cookie only) iframe the way TipTap's YouTube node expects. */
export function wrapYoutubeEmbeds(html: string): string {
  return html.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, (iframe) => `<div data-youtube-video="">${iframe}</div>`);
}

/** Sanitised HTML for the storefront and the HTML tab. */
export function productHtmlForEditor(value: string): string {
  return sanitizeProductHtml(plainTextToHtml(value));
}

/** What generateJSON gets: the sanitised HTML with YouTube wrappers restored. */
export function productHtmlForTiptap(value: string): string {
  return wrapYoutubeEmbeds(productHtmlForEditor(value));
}
