/**
 * Product description and tab HTML. Runs wherever this HTML is rendered (the storefront is the
 * real safety boundary because owners can write rows directly) and in the dashboard before saving.
 */
import sanitizeHtml from "sanitize-html";

export const MAX_PRODUCT_HTML_BYTES = 100 * 1024;

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "blockquote",
    "ul", "ol", "li", "a", "img", "hr",
    "table", "thead", "tbody", "tr", "th", "td", "iframe",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    img: ["src", "alt", "title", "width", "height"],
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan"],
    iframe: ["src", "width", "height", "allowfullscreen", "title"],
  },
  allowedSchemes: ["https", "mailto", "tel"],
  allowedSchemesByTag: { img: ["https"], iframe: ["https"] },
  allowedSchemesAppliedToAttributes: ["href", "src"],
  allowProtocolRelative: false,
  allowedIframeHostnames: ["www.youtube-nocookie.com"],
  disallowedTagsMode: "discard",
  nonTextTags: ["script", "style", "textarea", "option", "noscript"],
  transformTags: {
    a: (tagName, attribs) => {
      const out: Record<string, string> = {};
      if (attribs.href) out.href = attribs.href;
      if (attribs.target === "_blank") out.target = "_blank";
      if (/^https?:/i.test(attribs.href || "")) out.rel = "noopener noreferrer";
      return { tagName, attribs: out };
    },
  },
  exclusiveFilter: (frame) =>
    (frame.tag === "img" && !frame.attribs.src) || (frame.tag === "iframe" && !frame.attribs.src),
};

export function sanitizeProductHtml(html: string | null | undefined): string {
  if (!html) return "";
  let input = String(html);
  const bytes = new TextEncoder().encode(input);
  if (bytes.length > MAX_PRODUCT_HTML_BYTES) {
    // Cut on a byte budget; a split multi-byte character is dropped, not mangled.
    input = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, MAX_PRODUCT_HTML_BYTES)).replace(/�$/, "");
  }
  return sanitizeHtml(input, OPTIONS).trim();
}

/** True when the HTML has no text and no media. */
export function isBlankHtml(html: string | null | undefined): boolean {
  if (!html) return true;
  if (/<(img|iframe|hr|table)\b/i.test(html)) return false;
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/&nbsp;/g, " ").trim();
  return text.length === 0;
}

/** Plain-text descriptions (older products) are shown as text; HTML ones are sanitised. */
export function looksLikeHtml(value: string | null | undefined): boolean {
  return !!value && /<\/?(p|br|hr|h[1-6]|ul|ol|li|strong|em|s|a|img|iframe|table|div|span|b|i|u|blockquote)\b[^>]*>/i.test(value);
}

/** For meta descriptions and other text-only places. */
export function htmlToPlainText(value: string | null | undefined): string {
  if (!value) return "";
  return sanitizeHtml(String(value).replace(/<\/(p|li|h[2-4]|br)>/gi, " "), { allowedTags: [], allowedAttributes: {} })
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}
