/**
 * Starter pages for theme sample links. A theme whose footer links point at the store's own
 * pages ("Delivery", "Contacts", ...) lists those labels in `starterPages`. When the theme is
 * applied, every page the store does not have yet is created in the normal pages system
 * (published, in the footer) with short starter text the owner can edit or unpublish.
 *
 * Rules:
 * - never overwrite or duplicate: a store page that already matches the label (by title,
 *   slug or a known alias, published or not) or holds the slug is left alone, and the insert
 *   ignores a slug taken in the meantime, so running it twice makes no copies;
 * - the plan's page limit is respected: pages that do not fit are skipped (their links stay
 *   hidden on the live store, as before);
 * - starter text makes no claims: no programme, gift card, reviews, shops or delivery promises
 *   the store may not have. Offer pages (gift cards, loyalty) are created as unpublished drafts
 *   for the owner to fill in and publish (their links stay hidden until then); the rest point
 *   customers at the store's public contact email;
 * - the owner's account email is never published. Contacts is the storefront contact form,
 *   which delivers to the owner's inbox (and email) server-side, so a store without a public
 *   contact email still has a working way to be reached. Its public email (when set) shows once,
 *   in the form's Email block; the intro text never repeats it.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkPageLimit } from "@/lib/stores/ownerPages";
import { findStorePageFor, type StorePageRef } from "@/lib/themes/samplePageLinks";
import { plainTextToTiptapDoc } from "@/lib/pages/richText";
import { isSitePlanName } from "@/lib/themes/siteMode";
import { planHasBlog } from "@/lib/blog/plan";
import {
  BLOG_STARTER_LABEL,
  SHOP_ONLY_STARTER_LABELS,
  starterPageDraft,
  type StarterPageDraft,
  type StarterStore,
} from "@/lib/themes/starterCopy";

export {
  DEFAULT_STARTER_PAGES,
  STARTER_PAGE_LABELS,
  starterPageDraft,
  type StarterPageDraft,
  type StarterStore,
} from "@/lib/themes/starterCopy";


/**
 * The pages to create: one per label the store has no page for (by title, slug or alias,
 * published or not) whose slug is free, capped at `room` pages. Pure, for unit tests.
 */
export function planStarterPages(
  labels: readonly string[],
  existing: StorePageRef[],
  store: StarterStore,
  room: number | null = null,
  publish = false,
  website = false
): StarterPageDraft[] {
  const taken = new Set(existing.map((p) => (p.slug ?? "").toLowerCase()));
  const known = [...existing];
  const out: StarterPageDraft[] = [];
  for (const label of labels) {
    if (room !== null && out.length >= room) break;
    if (findStorePageFor(label, known)) continue;
    const draft = starterPageDraft(label, store, publish, website);
    if (!draft || taken.has(draft.slug)) continue;
    out.push(draft);
    taken.add(draft.slug);
    known.push({ title: draft.title, slug: draft.slug });
  }
  return out;
}

/**
 * Adds the Blog page to a website's starter pages when its plan has the blog. Every website theme
 * gets it without listing it, so a new theme never has to remember it. Shops and plain website
 * plans are unchanged. Pure, for unit tests.
 */
export function withBlogPage(labels: readonly string[], website: boolean, planName: string | null | undefined): readonly string[] {
  if (!website) return labels;
  // The plan decides, never the theme: a theme that lists Blog itself still gets none on a plain website plan.
  const rest = labels.filter((l) => l !== BLOG_STARTER_LABEL);
  return planHasBlog(planName) ? [...rest, BLOG_STARTER_LABEL] : rest;
}

/** A text section the storefront page renders and the page builder edits. */
export function starterPageSections(draft: StarterPageDraft): Record<string, unknown>[] {
  if (draft.contactForm) {
    // One section, so the heading, text, email and form share one container and left edge.
    return [
      {
        id: `starter-${draft.slug}`,
        type: "contact_form",
        form_heading: draft.title,
        intro: draft.content,
        email: draft.contactForm.email,
        phone: "",
        address: "",
      },
    ];
  }
  return [
    {
      id: `starter-${draft.slug}`,
      type: "text",
      heading: draft.title,
      content: draft.content,
      content_doc: plainTextToTiptapDoc(draft.content),
    },
  ];
}

/**
 * Creates the theme's missing starter pages for a store. Never throws: a theme switch must not
 * fail because a page could not be made (the link then stays hidden, as before).
 */
export async function ensureThemeStarterPages(
  admin: SupabaseClient,
  storeId: string,
  labels: readonly string[] | undefined,
  opts: { unlimitedPlansOnly?: boolean; publish?: boolean; website?: boolean } = {}
): Promise<{ created: string[]; error?: string }> {
  if (!labels || labels.length === 0) return { created: [] };
  try {
    const [{ data: store, error: storeErr }, { data: pages, error: pagesErr }] = await Promise.all([
      admin.from("stores").select("name, contact_email, description, current_plan_name").eq("id", storeId).maybeSingle(),
      admin.from("store_pages").select("title, slug, footer_order").eq("store_id", storeId),
    ]);
    if (storeErr || pagesErr || !store) return { created: [], error: storeErr?.message || pagesErr?.message || "Store not found" };
    const existing = (pages ?? []) as Array<StorePageRef & { footer_order?: number | null }>;
    const limit = checkPageLimit(store.current_plan_name, existing.length);
    if (opts.unlimitedPlansOnly && limit.maxPages !== null) return { created: [] };
    const room = limit.maxPages === null ? null : Math.max(0, limit.maxPages - limit.currentTotal);
    // A website (website theme or website plan) never gets a shop-only page.
    const website = Boolean(opts.website) || isSitePlanName(store.current_plan_name);
    const wanted = withBlogPage(website ? labels.filter((l) => !SHOP_ONLY_STARTER_LABELS.includes(l)) : labels, website, store.current_plan_name);
    const drafts = planStarterPages(wanted, existing, store, room, Boolean(opts.publish), website);
    if (drafts.length === 0) return { created: [] };
    const firstOrder = existing.reduce((max, p) => Math.max(max, Number(p.footer_order) || 0), 0) + 1;
    const rows = drafts.map((draft, i) => ({
      store_id: storeId,
      title: draft.title,
      slug: draft.slug,
      is_published: !draft.draft,
      show_in_header: false,
      show_in_footer: true,
      footer_order: firstOrder + i,
      content_json: starterPageSections(draft),
    }));
    // (store_id, slug) is unique: a page made in the meantime is kept, never overwritten.
    const { data: inserted, error } = await admin
      .from("store_pages")
      .upsert(rows, { onConflict: "store_id,slug", ignoreDuplicates: true })
      .select("slug");
    if (error) return { created: [], error: error.message };
    return { created: (inserted ?? []).map((r: { slug: string }) => r.slug) };
  } catch (err) {
    return { created: [], error: err instanceof Error ? err.message : String(err) };
  }
}
