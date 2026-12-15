/**
 * "Add page" in the theme editor.
 *
 * The editor does not create pages itself: it sends the same request as Online Store > Pages
 * (POST /api/dashboard/stores/<id>/pages), so plan limits, address clashes and part cleaning
 * all stay in one place. This file only holds what the editor adds on top: the three starting
 * layouts (each with sample content the owner then overwrites), the request body, and plain
 * words for every way the request can fail.
 */
import type { PageSection } from "@/types/database";
import { generateSectionId } from "@/lib/pages/schemas";
import { plainTextToTiptapDoc } from "@/lib/pages/richText";
import { slugFromTitle } from "@/lib/pages/ownerPageContent";

export type PageStartKind = "blank" | "text" | "gallery";

export const PAGE_STARTS: { kind: PageStartKind; label: string; hint: string }[] = [
  { kind: "blank", label: "Blank", hint: "A title and room to add your own parts." },
  { kind: "text", label: "Text", hint: "A title with a few paragraphs to rewrite." },
  { kind: "gallery", label: "Gallery", hint: "A title and a grid of pictures to swap." },
];

/** Neutral sample pictures that ship with the app (no people, no brands). */
export const SAMPLE_GALLERY_PHOTOS = [
  "/themes/portfolio/lowtide-g1.jpg",
  "/themes/portfolio/lowtide-g2.jpg",
  "/themes/portfolio/lowtide-g3.jpg",
  "/themes/portfolio/lowtide-g4.jpg",
];

function titlePart(title: string, subtitle: string): PageSection {
  return {
    id: generateSectionId(),
    type: "title",
    title_text: title,
    title_size: "l",
    title_label: "",
    title_subtitle: subtitle,
    title_align: "left",
    title_level: "h1",
  } as PageSection;
}

function textPart(paragraphs: string[]): PageSection {
  const content = paragraphs.join("\n\n");
  return { id: generateSectionId(), type: "text", content, content_doc: plainTextToTiptapDoc(content) } as PageSection;
}

/** The sample parts of a starting layout. `name` is the page name the owner typed. */
export function startingParts(kind: PageStartKind, name: string): PageSection[] {
  const title = name.trim() || "New page";
  if (kind === "gallery") {
    return [
      titlePart(title, "A few pictures that show what you do."),
      {
        id: generateSectionId(),
        type: "gallery",
        heading: "",
        layout: "grid",
        columns: 2,
        lightbox: true,
        photos: SAMPLE_GALLERY_PHOTOS.map((url, i) => ({
          id: `photo_${i + 1}`,
          url,
          alt: `Sample picture ${i + 1}. Replace it with your own.`,
          caption: "",
        })),
      } as PageSection,
    ];
  }
  if (kind === "text") {
    return [
      titlePart(title, "A short line that says what this page is about."),
      textPart([
        "This is sample text. Click it and write about your business, your story or the thing you want visitors to know.",
        "Add a second paragraph, a list or a link. Use the Add to this page buttons below to add pictures, buttons and more parts.",
      ]),
    ];
  }
  return [
    titlePart(title, "Replace this line with a short introduction."),
    textPart(["Sample text. Replace it with your own words, or add more parts."]),
  ];
}

export function suggestedSlug(name: string): string {
  return slugFromTitle(name);
}

export interface AddPageInput {
  name: string;
  slug: string;
  start: PageStartKind;
  addToMenu: boolean;
}

/** What to call the owner's site in a message: "website", "store", or "site" when the type is not known. */
export type SiteWord = "website" | "store" | "site";

/** The web addresses a theme's own pages already use ("home" and the page tabs, plus the fixed ones). */
const FIXED_THEME_ADDRESSES = ["about", "services", "work", "contact", "product", "cart"] as const;
export function themeOwnAddresses(pageKeys: readonly string[] = []): string[] {
  const all = ["", "home", ...pageKeys.map((k) => (k === "home" ? "" : String(k))), ...FIXED_THEME_ADDRESSES];
  return Array.from(new Set(all));
}

/** Plain message for a web address that one of the theme's own pages already uses. */
export const THEME_ADDRESS_MESSAGE =
  "This web address is already used by one of your theme's own pages, so a new page there would never show. Choose another address.";

/** True when the address is one the theme's own pages use. */
export function isThemeAddress(slug: string, blocked: readonly string[] | undefined): boolean {
  const clean = slug.trim().toLowerCase().replace(/^\/+/, "");
  return Boolean(blocked && blocked.includes(clean));
}

/** Why a form cannot be sent yet, in plain words, or null when it can. */
export function addPageFormError(
  input: Pick<AddPageInput, "name" | "slug">,
  blockedSlugs?: readonly string[]
): string | null {
  if (!input.name.trim()) return "Give your page a name.";
  const slug = input.slug.trim().toLowerCase();
  if (!slug) return "The web address is empty. Use letters or numbers.";
  if (!/^[a-z0-9-]+$/.test(slug)) return "The web address can only use lowercase letters, numbers and hyphens.";
  if (isThemeAddress(slug, blockedSlugs)) return THEME_ADDRESS_MESSAGE;
  return null;
}

/**
 * The body of the shared create request. The menu is not set here: "Add to menu" goes through
 * the Menus data afterwards (addPageToMenu), so the page flags stay off to avoid a double link.
 */
export function createPageBody(input: AddPageInput) {
  return {
    title: input.name.trim(),
    slug: input.slug.trim().toLowerCase(),
    sections: startingParts(input.start, input.name),
    show_in_header: false,
    show_in_footer: false,
    // Hidden until the owner shows it: visitors never see sample text.
    is_published: false,
  };
}

/** Plain words for a failed create. Nothing here says "created". */
export function addPageErrorMessage(
  result: { status: number; json?: { error?: string; code?: string } | null } | { networkFailed: true },
  site: SiteWord = "site"
): string {
  if ("networkFailed" in result) {
    return "We could not reach the server, so the page was not created. Check your connection and try again.";
  }
  const { status, json } = result;
  if (json?.code === "plan_limit" || json?.code === "PAGE_LIMIT_REACHED") {
    return json.error || "Your plan has reached its page limit. Upgrade your plan to add more pages.";
  }
  if (status === 409) return "Another page already uses this web address. Change the address and try again.";
  if (status === 401 || status === 403) return `You are not allowed to add pages to this ${site}. Sign in again and retry.`;
  return json?.error || "We could not create this page. Nothing was added.";
}

export interface OwnerPageRow {
  id: string;
  title: string;
  slug: string;
  is_published?: boolean;
  content_json?: unknown;
  [key: string]: unknown;
}

/** Starter pages that only make sense for a shop. */
export const SHOP_ONLY_PAGE_SLUGS: readonly string[] = ["shipping-and-returns", "privacy-policy"];

/**
 * A shop-only starter page that is still an unpublished draft. A website has no shipping and no
 * privacy link, so its tab is hidden; a page the owner has already published stays editable.
 */
export function isShopOnlyDraft(p: { slug?: unknown; is_published?: boolean }): boolean {
  return SHOP_ONLY_PAGE_SLUGS.includes(String(p.slug)) && p.is_published !== true;
}

/** Tabs for owner pages, in the order the server lists them. A page whose address is a theme page is skipped. */
export function ownerPageTabs(
  pages: OwnerPageRow[] | null | undefined,
  themePageSlugs: readonly string[] = [],
  opts: { websiteMode?: boolean } = {}
) {
  const taken = new Set(themePageSlugs);
  return (pages ?? [])
    .filter((p) => p && p.id && p.slug && !taken.has(String(p.slug)))
    .filter((p) => !(opts.websiteMode && isShopOnlyDraft(p)))
    .map((p) => ({ id: String(p.id), label: String(p.title || p.slug), slug: String(p.slug), hidden: p.is_published === false }));
}

/**
 * The pages API names a page's parts `sections` when it lists or creates, and `content_json`
 * when it saves. The editor keeps one name (`content_json`) so a save never starts from an empty list.
 */
export function normalizeOwnerPageRow(row: OwnerPageRow): OwnerPageRow {
  const parts = Array.isArray(row.content_json) ? row.content_json : Array.isArray(row.sections) ? row.sections : [];
  return { ...row, content_json: parts };
}
