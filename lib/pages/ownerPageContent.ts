import type { PageSection } from "@/types/database";
import { plainTextToTiptapDoc, tiptapDocToPlainText } from "@/lib/pages/richText";
import { isSafeLinkUrl } from "@/lib/themes/linkValue";
import { validateContentJson, generateSectionId } from "@/lib/pages/schemas";

/**
 * Owner-facing page content. A page is a list of "parts" stored in store_pages.content_json
 * (the same column the storefront renders). Owners see four kinds of part:
 *   text   -> type "text"        (rich text: headings, bold, lists, links, images, dividers)
 *   image  -> type "image_text"  (picture next to a short text, optional button)
 *   button -> type "cta_banner"  (a heading, a line of text and one button)
 *   space  -> type "spacer"      (empty space)
 *   title  -> type "title"       (big title, optional label and second line)
 */
export const MAX_PAGE_PARTS = 60;
export const MAX_PAGE_BYTES = 400_000;

export type OwnerPartKind = "text" | "image" | "button" | "space" | "title";

export function partKind(section: PageSection): OwnerPartKind | "other" {
  switch (section.type) {
    case "text":
      return "text";
    case "image_text":
      return "image";
    case "cta_banner":
      return "button";
    case "spacer":
      return "space";
    case "title":
      return "title";
    default:
      return "other";
  }
}

export function newPart(kind: OwnerPartKind): PageSection {
  const id = generateSectionId();
  switch (kind) {
    case "text":
      return { id, type: "text", content: "", content_doc: plainTextToTiptapDoc("") } as PageSection;
    case "image":
      return {
        id,
        type: "image_text",
        heading: "",
        content: "",
        image_url: "",
        image_alt: "",
        image_position: "left",
      } as PageSection;
    case "button":
      return {
        id,
        type: "cta_banner",
        cta_heading: "",
        cta_description: "",
        cta_button_text: "",
        cta_button_url: "",
        cta_background_color: "",
      } as PageSection;
    case "space":
      return { id, type: "spacer", height: 48 } as PageSection;
    case "title":
      return {
        id,
        type: "title",
        title_text: "",
        title_size: "l",
        title_label: "",
        title_subtitle: "",
        title_align: "left",
        title_level: "h2",
      } as PageSection;
  }
}

/** Older pages (and the old 5-line box) kept plain text; turn it into one text part. */
export function partsFromPlainText(text: string): PageSection[] {
  const clean = (text || "").trim();
  if (!clean) return [];
  return [
    { id: generateSectionId(), type: "text", content: clean, content_doc: plainTextToTiptapDoc(clean) } as PageSection,
  ];
}

export function slugFromTitle(title: string): string {
  return (title || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Short text for page lists and search ("what is on this page"). */
export function pagePlainText(sections: PageSection[]): string {
  const bits: string[] = [];
  for (const s of sections || []) {
    const any = s as Record<string, any>;
    if (any.content_doc) bits.push(tiptapDocToPlainText(any.content_doc));
    else if (typeof any.content === "string") bits.push(any.content);
    if (typeof any.heading === "string") bits.push(any.heading);
    if (typeof any.cta_heading === "string") bits.push(any.cta_heading);
    if (typeof any.title_text === "string") bits.push(any.title_text);
  }
  return bits.join(" ").replace(/\s+/g, " ").trim();
}

export function validateOwnerParts(parts: unknown): { ok: true; parts: PageSection[] } | { ok: false; error: string } {
  if (!Array.isArray(parts)) return { ok: false, error: "Page content must be a list." };
  if (parts.length > MAX_PAGE_PARTS) return { ok: false, error: `A page can have up to ${MAX_PAGE_PARTS} parts.` };
  const list = parts as PageSection[];
  for (const p of list) {
    if (!p || typeof p !== "object") return { ok: false, error: "A part of the page is not valid." };
    const any = p as Record<string, any>;
    for (const key of ["cta_button_url", "ctaLink"]) {
      if (typeof any[key] === "string" && !isSafeLinkUrl(any[key])) {
        return { ok: false, error: "A button link is not allowed. Use a page address starting with / or a full https:// link." };
      }
    }
    if (typeof any.image_url === "string" && any.image_url && !/^(\/|https:\/\/)/i.test(any.image_url)) {
      return { ok: false, error: "A picture address is not allowed." };
    }
  }
  const valid = validateContentJson(list);
  if (valid !== true) return { ok: false, error: valid };
  if (JSON.stringify(list).length > MAX_PAGE_BYTES) return { ok: false, error: "This page is too long. Split it into two pages." };
  return { ok: true, parts: list };
}
