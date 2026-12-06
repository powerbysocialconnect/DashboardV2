import sanitizeHtml from "sanitize-html"

const ALLOWED_SCHEMES = ["https", "mailto"]

/** Spec allowlist: p, br, strong, em, u, ul, ol, li, a[href], h3, h4. Links: https:, mailto: or relative only. */
export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ["p", "br", "strong", "em", "u", "ul", "ol", "li", "a", "h3", "h4"],
    allowedAttributes: { a: ["href"] },
    allowedSchemes: ALLOWED_SCHEMES,
    allowedSchemesAppliedToAttributes: ["href"],
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, rel: "noopener noreferrer" },
      }),
    },
  }).replace(/<a\b([^>]*?)\srel="noopener noreferrer"/g, "<a$1")
}

export function plainTextLength(html: string): number {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/&amp;/g, "&").trim().length
}

/** True when sanitised HTML has no visible content (e.g. "<p></p>"). */
export function isEmptyRichText(html: string): boolean {
  return plainTextLength(html) === 0
}
