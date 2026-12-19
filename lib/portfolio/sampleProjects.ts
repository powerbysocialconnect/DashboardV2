/**
 * Seeds the 4 built-in Portfolio sample projects as real editable rows in store_projects when a
 * Portfolio website is created or first gets the Portfolio theme (founder rule, 15 Dec 2026:
 * every website comes with sample data in every section so the owner can edit, hide, move, or
 * delete it). Runs only when the site has zero projects so owner edits or deletions stay respected.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProjectPhoto } from "./model";

export interface SampleProjectSeed {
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

export const PORTFOLIO_SAMPLE_PROJECT_SEEDS: SampleProjectSeed[] = [
  {
    title: "Low Tide",
    slug: "low-tide",
    category: "Packaging",
    subtitle: "A crisp new look for a sparkling drinks concept.",
    cover_url: "/themes/groundwork/lowtide-cover.jpg",
    body_html:
      "<p>Low Tide is a concept for a sparkling drink with a simple brief: feel refreshing before someone even opens the can.</p><p>Cobalt blue and a cream curve give the range a clear shelf presence. A simple circle ties the cans together, and a cobalt tray lets the design show through.</p>",
    gallery: [
      { url: "/themes/groundwork/lowtide-g1.jpg", alt: "Can detail" },
      { url: "/themes/groundwork/lowtide-g2.jpg", alt: "Can with glass" },
      { url: "/themes/groundwork/lowtide-g3.jpg", alt: "Cans in a tray" },
      { url: "/themes/groundwork/lowtide-g4.jpg", alt: "Two cans" },
    ],
    sort_order: 0,
    is_visible: true,
  },
  {
    title: "Fieldline Press",
    slug: "fieldline-press",
    category: "Editorial",
    subtitle: "A calm editorial system for an independent publisher.",
    cover_url: "/themes/groundwork/fieldline.jpg",
    body_html:
      "<p>Fieldline Press publishes essays and monographs on architecture and craft. The brief was to build a restrained grid that lets photography and type breathe.</p><p>Warm off-white paper stocks and generous margins keep long-form reading comfortable across print and screen.</p>",
    gallery: [
      { url: "/themes/groundwork/work-fieldline.jpg", alt: "Fieldline Press spread" },
    ],
    sort_order: 1,
    is_visible: true,
  },
  {
    title: "Sundown Coffee",
    slug: "sundown-coffee",
    category: "Brand identity",
    subtitle: "A warm brand identity for a small-batch coffee roaster.",
    cover_url: "/themes/groundwork/sundown.jpg",
    body_html:
      "<p>Sundown Coffee roasts seasonal single-origin beans in small batches. The identity pairs bold colour blocks with clear tasting notes so bags stand out on a busy shelf.</p><p>Simple geometric stamps adapt cleanly from retail pouches to takeaway cups and menus.</p>",
    gallery: [
      { url: "/themes/groundwork/work-sundown.jpg", alt: "Sundown Coffee packaging" },
    ],
    sort_order: 2,
    is_visible: true,
  },
  {
    title: "Soft Circuit",
    slug: "soft-circuit",
    category: "Art direction",
    subtitle: "Art direction for a studio exploring tactile digital objects.",
    cover_url: "/themes/groundwork/softcircuit.jpg",
    body_html:
      "<p>Soft Circuit brings together industrial design and quiet digital interfaces. The art direction focuses on matte surfaces, soft shadows, and unhurried motion.</p><p>Every frame was lit to highlight texture over gloss so the objects feel approachable and everyday.</p>",
    gallery: [
      { url: "/themes/groundwork/work-softcircuit.jpg", alt: "Soft Circuit study" },
    ],
    sort_order: 3,
    is_visible: true,
  },
];

export interface SampleProjectsResult {
  created: number;
  skipped?: "has-projects" | "not-portfolio" | "error";
}

/**
 * Seeds write the Groundwork photo folder for every saved theme code. The legacy code
 * "portfolio" is an alias of Groundwork, and its old folder no longer exists on disk, so
 * it must not get its own paths. The parameter is kept so existing callers still compile.
 */
export async function ensureSampleProjects(
  admin: SupabaseClient,
  storeId: string,
  _themeCode: "portfolio" | "groundwork" = "groundwork"
): Promise<SampleProjectsResult> {
  const existing = await admin
    .from("store_projects")
    .select("id", { head: true, count: "exact" })
    .eq("store_id", storeId);
  if (existing.error) {
    console.error("[portfolio samples]", storeId, existing.error.message);
    return { created: 0, skipped: "error" };
  }
  if ((existing.count ?? 0) > 0) return { created: 0, skipped: "has-projects" };

  const rows = PORTFOLIO_SAMPLE_PROJECT_SEEDS.map((p) => ({
    store_id: storeId,
    title: p.title,
    slug: p.slug,
    category: p.category,
    subtitle: p.subtitle,
    cover_url: p.cover_url,
    body_html: p.body_html,
    gallery: p.gallery.map((g) => ({ ...g })),
    sort_order: p.sort_order,
    is_visible: p.is_visible,
  }));

  const inserted = await admin
    .from("store_projects")
    .upsert(rows, { onConflict: "store_id,slug", ignoreDuplicates: true })
    .select("id");
  if (inserted.error) {
    console.error("[portfolio samples]", storeId, inserted.error.message);
    return { created: 0, skipped: "error" };
  }
  return { created: inserted.data?.length ?? 0 };
}
