/**
 * Portfolio projects and the contact form question: types, limits and strict validation.
 * No server imports, so the dashboard, API, storefront and tests share one set of rules.
 */
import { sanitizeProductHtml, MAX_PRODUCT_HTML_BYTES } from "../products/sanitizeProductHtml";

export const PROJECT_LIMITS = {
  title: 120,
  slug: 80,
  category: 60,
  subtitle: 200,
  alt: 160,
  galleryMax: 8,
  perStore: 100,
} as const;

export const CONTACT_NEED_LIMITS = { label: 80, option: 80, options: 12 } as const;

export interface ProjectPhoto {
  url: string;
  alt: string;
}

/** Row shape of public.store_projects. */
export interface ProjectRow {
  id: string;
  store_id: string;
  title: string;
  slug: string;
  category: string;
  subtitle: string;
  cover_url: string;
  body_html: string;
  gallery: ProjectPhoto[];
  sort_order: number;
  is_visible: boolean;
}

export type ProjectInput = Omit<ProjectRow, "id" | "store_id" | "sort_order">;

export interface ContactNeedSettings {
  /** The owner's question; empty means the theme's default wording. */
  label: string;
  options: string[];
}

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, PROJECT_LIMITS.slug)
    .replace(/-+$/g, "");
}

/** Sample projects use the demo photos shipped with the Groundwork (formerly Portfolio) theme. */
export const PORTFOLIO_SAMPLE_PHOTO = /^\/themes\/(?:portfolio|groundwork)\/[a-z0-9._-]+\.(?:jpe?g|webp|png)$/i;

/** Photos must be files uploaded for this store (which is also what counts towards its storage). */
export function storePhotoPrefix(supabaseUrl: string, storeId: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/products/stores/${storeId}/`;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const fail = (error: string) => ({ ok: false as const, error });

function text(raw: unknown, max: number, name: string): Result<string> {
  if (raw === undefined || raw === null) return { ok: true, value: "" };
  if (typeof raw !== "string") return fail(`${name} must be text.`);
  const value = raw.trim();
  if (value.length > max) return fail(`${name} can be at most ${max} characters.`);
  return { ok: true, value };
}

function isStorePhoto(url: string, photoPrefix: string): boolean {
  if (PORTFOLIO_SAMPLE_PHOTO.test(url) && !url.includes("..")) return true;
  if (!url.startsWith(photoPrefix) || url.length > 1000) return false;
  const file = url.slice(photoPrefix.length);
  return /^[a-z0-9._-]+$/i.test(file) && !file.includes("..");
}

/** Validates a complete project (a new one, or a saved row merged with an edit). */
export function validateProject(raw: unknown, photoPrefix: string): Result<ProjectInput> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail("Send the project details.");
  const body = raw as Record<string, unknown>;

  const title = text(body.title, PROJECT_LIMITS.title, "The title");
  if (!title.ok) return title;
  if (!title.value) return fail("Give the project a title.");

  const category = text(body.category, PROJECT_LIMITS.category, "The category");
  if (!category.ok) return category;
  const subtitle = text(body.subtitle, PROJECT_LIMITS.subtitle, "The short subtitle");
  if (!subtitle.ok) return subtitle;

  if (body.slug !== undefined && body.slug !== null && typeof body.slug !== "string") {
    return fail("The web address must be text.");
  }
  const typedSlug = typeof body.slug === "string" ? body.slug.trim() : "";
  const slug = slugify(typedSlug || title.value);
  if (!slug) return fail("Add a web address using letters or numbers.");

  const cover = text(body.cover_url, 1000, "The cover photo");
  if (!cover.ok) return cover;
  if (cover.value && !isStorePhoto(cover.value, photoPrefix)) return fail("Upload the cover photo again.");

  const rawGallery = body.gallery ?? [];
  if (!Array.isArray(rawGallery)) return fail("The gallery must be a list of photos.");
  if (rawGallery.length > PROJECT_LIMITS.galleryMax) {
    return fail(`The gallery holds up to ${PROJECT_LIMITS.galleryMax} photos.`);
  }
  const gallery: ProjectPhoto[] = [];
  for (const item of rawGallery) {
    const url = typeof item?.url === "string" ? item.url.trim() : "";
    if (!isStorePhoto(url, photoPrefix)) return fail("Upload the gallery photo again.");
    const alt = text(item.alt, PROJECT_LIMITS.alt, "A photo description");
    if (!alt.ok) return alt;
    gallery.push({ url, alt: alt.value });
  }

  if (body.body_html !== undefined && body.body_html !== null && typeof body.body_html !== "string") {
    return fail("The project text must be text.");
  }
  const rawHtml = (body.body_html as string | null | undefined) ?? "";
  if (new TextEncoder().encode(rawHtml).length > MAX_PRODUCT_HTML_BYTES) {
    return fail("The project text is too long.");
  }

  if (body.is_visible !== undefined && typeof body.is_visible !== "boolean") {
    return fail("Visible must be on or off.");
  }
  const isVisible = body.is_visible === true;
  if (isVisible && (!cover.value || gallery.length === 0)) {
    return fail("Add a cover photo and at least one gallery photo before showing this project.");
  }

  return {
    ok: true,
    value: {
      title: title.value,
      slug,
      category: category.value,
      subtitle: subtitle.value,
      cover_url: cover.value,
      body_html: sanitizeProductHtml(rawHtml),
      gallery,
      is_visible: isVisible,
    },
  };
}

/** Stored JSON is never trusted: keep well-formed web photos or Portfolio sample photos only. */
export function readGallery(raw: unknown): ProjectPhoto[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (p) =>
        typeof p?.url === "string" &&
        !p.url.includes("..") &&
        (/^https?:\/\//.test(p.url) || PORTFOLIO_SAMPLE_PHOTO.test(p.url))
    )
    .slice(0, PROJECT_LIMITS.galleryMax)
    .map((p) => ({ url: p.url, alt: typeof p.alt === "string" ? p.alt : "" }));
}

export function validateContactNeedSettings(raw: unknown): Result<ContactNeedSettings> {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const label = text(body.label, CONTACT_NEED_LIMITS.label, "The question");
  if (!label.ok) return label;
  if (!Array.isArray(body.options)) return fail("Send the list of choices.");
  const options: string[] = [];
  for (const item of body.options) {
    const option = text(item, CONTACT_NEED_LIMITS.option, "A choice");
    if (!option.ok) return option;
    if (!option.value) continue;
    if (options.some((o) => o.toLowerCase() === option.value.toLowerCase())) {
      return fail(`"${option.value}" is listed twice.`);
    }
    options.push(option.value);
  }
  if (options.length > CONTACT_NEED_LIMITS.options) {
    return fail(`Add up to ${CONTACT_NEED_LIMITS.options} choices.`);
  }
  return { ok: true, value: { label: label.value, options } };
}
