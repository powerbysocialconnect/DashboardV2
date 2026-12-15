import type { SupabaseClient } from "@supabase/supabase-js";
import { getPlan } from "@/lib/billing/plans";
import type { PageSection } from "@/types/database";
import { partsFromPlainText } from "@/lib/pages/ownerPageContent";
import { plainTextToTiptapDoc, tiptapDocToPlainText } from "@/lib/pages/richText";

const RESERVED_SLUGS = new Set([
  "cart",
  "blog",
  "checkout",
  "products",
  "product",
  "collections",
  "collection",
  "login",
  "api",
  "account",
  "orders",
  "search",
  "admin",
  "dashboard",
  "pages",
  "success",
]);

export function normalizePageSlug(rawSlug: string): { ok: true; slug: string } | { ok: false; error: string } {
  const cleanSlug = rawSlug.trim().toLowerCase().replace(/^\/+/, "");
  if (!cleanSlug || !/^[a-z0-9-]+$/.test(cleanSlug)) {
    return {
      ok: false,
      error: "Slug must contain only lowercase letters, numbers, and hyphens.",
    };
  }
  if (RESERVED_SLUGS.has(cleanSlug)) {
    return {
      ok: false,
      error: `Slug "${cleanSlug}" is reserved.`,
    };
  }
  return { ok: true, slug: cleanSlug };
}

export function checkPageLimit(
  planSlug: string | null | undefined,
  existingExtraPagesCount: number
): {
  allowed: boolean;
  maxPages: number | null;
  currentTotal: number;
  message?: string;
} {
  const plan = getPlan(planSlug);
  const maxPages = plan.maxPages;
  const currentTotal = 1 + Math.max(0, existingExtraPagesCount);

  if (maxPages === null) {
    return { allowed: true, maxPages: null, currentTotal };
  }

  if (currentTotal >= maxPages) {
    const message =
      plan.name === "basic-site"
        ? "Basic Site includes 3 pages. Upgrade for more"
        : plan.name === "starter-site"
        ? "Starter Site includes 1 page. Upgrade to Basic Site for up to 3 pages."
        : `Your ${plan.displayName} plan includes up to ${maxPages} pages. Upgrade for more.`;
    return { allowed: false, maxPages, currentTotal, message };
  }

  return { allowed: true, maxPages, currentTotal };
}

/**
 * store_pages has no page-level text column: the storefront renders `content_json` sections.
 * The owner dashboard edits the plain text of the page's first text section.
 */
export function ownerPageContent(contentJson: unknown): string {
  const sections = Array.isArray(contentJson) ? contentJson : [];
  const slot = ownerTextSlot(sections);
  if (!slot) return "";
  const s = sections[slot.index];
  if (slot.kind === "intro") return s.intro;
  const fromDoc = s.content_doc ? tiptapDocToPlainText(s.content_doc) : "";
  return fromDoc || (typeof s.content === "string" ? s.content : "");
}

/**
 * Where the owner's page text lives: the first text section, else the intro of a contact form
 * that has one (a contact page made of a single form section).
 */
function ownerTextSlot(sections: any[]): { index: number; kind: "text" | "intro" } | null {
  const text = sections.findIndex((s: any) => s && s.type === "text");
  if (text >= 0) return { index: text, kind: "text" };
  const form = sections.findIndex((s: any) => s && s.type === "contact_form" && typeof s.intro === "string");
  return form >= 0 ? { index: form, kind: "intro" } : null;
}

/** `content_json` with the owner's text in its first text section (added at the top if missing). */
export function withOwnerPageContent(contentJson: unknown, title: string, content: string): any[] {
  const sections = Array.isArray(contentJson) ? [...contentJson] : [];
  const slot = ownerTextSlot(sections);
  if (slot?.kind === "intro") {
    sections[slot.index] = { ...sections[slot.index], intro: content };
    return sections;
  }
  const patch = { content, content_doc: plainTextToTiptapDoc(content) };
  if (slot) {
    sections[slot.index] = { ...sections[slot.index], ...patch };
    return sections;
  }
  return [{ id: `sec-${Date.now()}`, type: "text", heading: title, ...patch }, ...sections];
}

const sameText = (a: string, b: string) => a.replace(/\r\n/g, "\n").trim() === b.replace(/\r\n/g, "\n").trim();

/**
 * The owner dashboard's save: the next `content_json`, or null when nothing changes.
 * The dashboard sends the plain text on every save, so text equal to what it was shown
 * leaves the section alone (keeping headings, links and bold from the page builder).
 * A renamed page's text section follows the new title while its heading was the old title.
 */
export function ownerPageContentPatch(
  contentJson: unknown,
  current: { title: string; nextTitle?: string; content?: string }
): any[] | null {
  let sections: any[] = Array.isArray(contentJson) ? [...contentJson] : [];
  let changed = false;
  const nextTitle = current.nextTitle;
  if (typeof current.content === "string" && !sameText(current.content, ownerPageContent(sections))) {
    sections = withOwnerPageContent(sections, nextTitle ?? current.title, current.content);
    changed = true;
  }
  if (nextTitle !== undefined && nextTitle !== current.title) {
    const slot = ownerTextSlot(sections);
    const key = slot?.kind === "intro" ? "form_heading" : "heading";
    if (slot && sections[slot.index][key] === current.title) {
      sections[slot.index] = { ...sections[slot.index], [key]: nextTitle };
      changed = true;
    }
  }
  return changed ? sections : null;
}

export async function listOwnerPages(admin: SupabaseClient, storeId: string) {
  const { data, error } = await admin
    .from("store_pages")
    .select(
      "id, store_id, title, slug, content_json, seo_title, seo_description, is_published, show_in_header, show_in_footer, nav_order, updated_at, created_at"
    )
    .eq("store_id", storeId)
    .order("nav_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) throw error;

  return (data || []).map((row: any) => ({
    id: row.id,
    title: row.title || "",
    slug: row.slug || "",
    content: ownerPageContent(row.content_json),
    sections: (row.content_json as PageSection[]) || [],
    seo_title: row.seo_title || "",
    seo_description: row.seo_description || "",
    is_published: Boolean(row.is_published),
    show_in_header: Boolean(row.show_in_header),
    show_in_footer: Boolean(row.show_in_footer),
    updated_at: row.updated_at,
  }));
}

export async function createOwnerPage(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    planSlug: string | null | undefined;
    title: string;
    slug: string;
    content: string;
    /** Rich parts of the page. When given, they win over `content`. */
    sections?: PageSection[];
    showInHeader?: boolean;
    showInFooter?: boolean;
    isPublished?: boolean;
    /** Addresses the theme's own pages use. A new page there would never show, so it is refused. */
    blockedSlugs?: readonly string[];
  }
): Promise<
  | { ok: true; page: any }
  | {
      ok: false;
      status: number;
      error: string;
      code?: string;
      limit?: number | null;
      used?: number;
      plan?: string;
    }
> {
  const title = opts.title.trim();
  if (!title) {
    return { ok: false, status: 400, error: "Page title is required" };
  }

  const slugRes = normalizePageSlug(opts.slug);
  if (!slugRes.ok) {
    return { ok: false, status: 400, error: slugRes.error };
  }

  if (opts.blockedSlugs?.includes(slugRes.slug)) {
    return {
      ok: false,
      status: 400,
      code: "theme_address",
      error:
        "This web address is already used by one of your theme's own pages, so a new page there would never show. Choose another address.",
    };
  }

  const { count } = await admin
    .from("store_pages")
    .select("id", { count: "exact", head: true })
    .eq("store_id", opts.storeId);

  const limit = checkPageLimit(opts.planSlug, count ?? 0);
  if (!limit.allowed) {
    const plan = getPlan(opts.planSlug);
    return {
      ok: false,
      status: 403,
      error: limit.message || "Page limit reached",
      code: "PAGE_LIMIT_REACHED",
      limit: limit.maxPages,
      used: limit.currentTotal,
      plan: plan.name,
    };
  }

  const { data: existing } = await admin
    .from("store_pages")
    .select("id")
    .eq("store_id", opts.storeId)
    .eq("slug", slugRes.slug)
    .maybeSingle();

  if (existing) {
    return { ok: false, status: 409, error: `A page with slug "${slugRes.slug}" already exists.` };
  }

  const { data: created, error } = await admin
    .from("store_pages")
    .insert({
      store_id: opts.storeId,
      title: title.slice(0, 100),
      slug: slugRes.slug,
      is_published: opts.isPublished !== false,
      show_in_header: opts.showInHeader !== false,
      show_in_footer: Boolean(opts.showInFooter),
      content_json: opts.sections ?? withOwnerPageContent([], title.slice(0, 100), opts.content || ""),
    })
    .select("id, title, slug, is_published, show_in_header, show_in_footer, updated_at")
    .single();

  if (error) {
    // A double click can pass the check above twice; the database's unique (store_id, slug) stops the second.
    if ((error as { code?: string }).code === "23505") {
      return { ok: false, status: 409, error: `A page with slug "${slugRes.slug}" already exists.` };
    }
    return { ok: false, status: 500, error: error.message };
  }

  return {
    ok: true,
    page: {
      ...created,
      content: opts.content || "",
      sections: opts.sections ?? partsFromPlainText(opts.content || ""),
    },
  };
}
