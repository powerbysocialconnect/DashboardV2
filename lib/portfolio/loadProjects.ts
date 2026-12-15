/**
 * Storefront loader for portfolio projects. Themes get their data from here
 * (see docs/PORTFOLIO_PROJECTS.md). Pass the storefront request client. `is_visible` is always
 * filtered here because a password-unlocked storefront reads with the service role, which
 * bypasses row level security.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitizeProductHtml } from "../products/sanitizeProductHtml";
import { readGallery, type ContactNeedSettings, type ProjectPhoto } from "./model";

export interface ProjectSummary {
  id: string;
  title: string;
  slug: string;
  category: string;
  subtitle: string;
  coverUrl: string;
  /** Photo list only (at most PROJECT_LIMITS.galleryMax, web URLs only); no body text. */
  gallery: ProjectPhoto[];
}

export interface Project extends ProjectSummary {
  /** Sanitised rich text ("The project"). */
  bodyHtml: string;
}

const SUMMARY_COLUMNS = "id, title, slug, category, subtitle, cover_url, gallery";

function toSummary(row: any): ProjectSummary {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    category: row.category || "",
    subtitle: row.subtitle || "",
    coverUrl: row.cover_url || "",
    gallery: readGallery(row.gallery),
  };
}

/** Visible projects in the owner's order. Empty on any error, so a storefront never breaks. */
export async function loadProjects(client: SupabaseClient, storeId: string): Promise<ProjectSummary[]> {
  const { data, error } = await client
    .from("store_projects")
    .select(SUMMARY_COLUMNS)
    .eq("store_id", storeId)
    .eq("is_visible", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return data.map(toSummary);
}

/** One visible project by its web address, plus the one after it (wraps round; null if alone). */
export async function loadProject(
  client: SupabaseClient,
  storeId: string,
  slug: string
): Promise<{ project: Project; next: ProjectSummary | null } | null> {
  const { data: row, error } = await client
    .from("store_projects")
    .select(`${SUMMARY_COLUMNS}, body_html`)
    .eq("store_id", storeId)
    .eq("slug", slug)
    .eq("is_visible", true)
    .maybeSingle();
  if (error || !row) return null;
  const found = row as any;
  return {
    project: {
      ...toSummary(found),
      bodyHtml: sanitizeProductHtml(found.body_html),
    },
    next: nextProject(await loadProjects(client, storeId), found.id),
  };
}

export function nextProject(all: ProjectSummary[], currentId: string): ProjectSummary | null {
  const index = all.findIndex((p) => p.id === currentId);
  if (index === -1 || all.length < 2) return null;
  return all[(index + 1) % all.length];
}

/** The first projects for a Home section: 2 to 4 of them, fewer only if fewer exist. */
export function pickHomeProjects(all: ProjectSummary[], count = 4): ProjectSummary[] {
  return all.slice(0, Math.min(4, Math.max(2, Math.floor(count) || 4)));
}

/** Category chips, in the order the categories first appear. Letter case is ignored. */
export function projectCategories(all: ProjectSummary[]): string[] {
  const seen = new Map<string, string>();
  for (const { category } of all) {
    const key = category.trim().toLowerCase();
    if (key && !seen.has(key)) seen.set(key, category.trim());
  }
  return [...seen.values()];
}

/** The owner's contact form question, or null when no choices are set up. */
export async function loadContactNeed(
  client: SupabaseClient,
  storeId: string
): Promise<ContactNeedSettings | null> {
  const { data, error } = await client
    .from("store_contact_settings")
    .select("need_label, need_options")
    .eq("store_id", storeId)
    .maybeSingle();
  if (error || !data) return null;
  const options: string[] = Array.isArray(data.need_options) ? data.need_options : [];
  return options.length ? { label: data.need_label || "", options } : null;
}
