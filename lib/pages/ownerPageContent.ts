import type { PageSection } from "@/types/database";
import { plainTextToTiptapDoc, tiptapDocToPlainText } from "@/lib/pages/richText";
import { isSafeLinkUrl } from "@/lib/themes/linkValue";
import { validateContentJson, generateSectionId } from "@/lib/pages/schemas";
import { partDef, type PartKind } from "@/lib/pages/parts";
import { isSafeBackgroundImage } from "@/lib/pages/parts/look";
import { cleanTextStyle } from "@/lib/pages/style/textStyle";
import { cleanSectionStyle } from "@/lib/themes/sectionColours";

/**
 * Owner-facing page content. A page is a list of "parts" stored in store_pages.content_json
 * (the same column the storefront renders). Owners see these kinds of part:
 *   text   -> type "text"        (rich text: headings, bold, lists, links, images, dividers)
 *   image  -> type "image_text"  (picture next to a short text, optional button)
 *   button -> type "cta_banner"  (a heading, a line of text and one button)
 *   space  -> type "spacer"      (empty space)
 *   title  -> type "title"       (big title, optional label and second line)
 *   faq    -> type "faq_rows"    (questions that open to show an answer)
 */
export const MAX_PAGE_PARTS = 60;
export const MAX_PAGE_BYTES = 400_000;

export type OwnerPartKind = PartKind;

export function partKind(section: PageSection): OwnerPartKind | "other" {
  switch (section.type) {
    case "text":
      return "text";
    case "image_text":
      return "image";
    case "icon_row":
      return "icon_row";
    case "cta_banner":
      return "button";
    case "spacer":
      return "space";
    case "title":
      return "title";
    case "faq_rows":
      return "faq";
    case "reviews":
      return "reviews";
    case "gallery":
      return "gallery";
    case "logo_strip":
      return "logo_strip";
    case "numbers_bar":
      return "numbers_bar";
    default:
      return "other";
  }
}

export function newPart(kind: OwnerPartKind): PageSection {
  return partDef(kind).defaults(generateSectionId());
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
    if (typeof any.review_heading === "string") bits.push(any.review_heading);
    if (Array.isArray(any.review_items)) for (const r of any.review_items) if (r && typeof r.quote === "string") bits.push(r.quote);
    if (typeof any.logo_label === "string") bits.push(any.logo_label);
    if (Array.isArray(any.logos)) {
      for (const l of any.logos) {
        if (l && typeof l.name === "string") bits.push(l.name);
      }
    }
    if (Array.isArray(any.numbers)) {
      for (const n of any.numbers) {
        if (n && typeof n.value === "string") bits.push(n.value);
        if (n && typeof n.label === "string") bits.push(n.label);
      }
    }
  }
  return bits.join(" ").replace(/\s+/g, " ").trim();
}

export function validateOwnerParts(parts: unknown): { ok: true; parts: PageSection[] } | { ok: false; error: string } {
  if (!Array.isArray(parts)) return { ok: false, error: "Page content must be a list." };
  if (parts.length > MAX_PAGE_PARTS) return { ok: false, error: `A page can have up to ${MAX_PAGE_PARTS} parts.` };
  // Clean each known part on save (keeps saved fields, cuts long text, drops unsafe look values).
  // Parts from the theme ("other") are not touched.
  const list = (parts as unknown[]).map((p) => {
    if (!p || typeof p !== "object") return p;
    const raw = p as Record<string, unknown>;
    const kind = partKind(p as PageSection);
    if (kind === "other") return p;
    const cleaned = partDef(kind).clean(raw) as unknown as Record<string, unknown>;
    if ("text_style" in raw && !("text_style" in cleaned)) {
      cleaned.text_style = raw.text_style;
    }
    if ("sectionStyle" in raw && !("sectionStyle" in cleaned)) {
      cleaned.sectionStyle = raw.sectionStyle;
    }
    return cleaned;
  }) as PageSection[];
  for (const p of list) {
    if (!p || typeof p !== "object") return { ok: false, error: "A part of the page is not valid." };
    const any = p as Record<string, any>;
    for (const key of ["cta_button_url", "ctaLink"]) {
      if (typeof any[key] === "string" && !isSafeLinkUrl(any[key])) {
        return { ok: false, error: "A button link is not allowed. Use a page address starting with / or a full https:// link." };
      }
    }
    if (any.look && typeof any.look === "object" && typeof any.look.backgroundImage === "string" && !isSafeBackgroundImage(any.look.backgroundImage)) {
      return { ok: false, error: "A background picture address is not allowed." };
    }
    if (typeof any.image_url === "string" && any.image_url && !/^(\/(?![\/\\])|https:\/\/)/i.test(any.image_url)) {
      return { ok: false, error: "A picture address is not allowed." };
    }
  }
  // Text fonts and colours: keep only known names, drop anything else.
  for (const p of list) {
    const any = p as Record<string, any>;
    if ("text_style" in any) {
      const ts = cleanTextStyle(any.text_style);
      if (ts) any.text_style = ts;
      else delete any.text_style;
    }
    if ("sectionStyle" in any) {
      const cs = cleanSectionStyle(any.sectionStyle);
      if (cs) any.sectionStyle = cs;
      else delete any.sectionStyle;
    }
  }
  const valid = validateContentJson(list);
  if (valid !== true) return { ok: false, error: valid };
  if (JSON.stringify(list).length > MAX_PAGE_BYTES) return { ok: false, error: "This page is too long. Split it into two pages." };
  return { ok: true, parts: list };
}
