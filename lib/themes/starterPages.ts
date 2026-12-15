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

export interface StarterStore {
  name?: string | null;
  contact_email?: string | null;
  description?: string | null;
}

interface StarterCopy {
  slug: string;
  body: (store: { name: string; email: string; description: string }) => string[];
  /** The page is one contact form section, its text as the form's intro. */
  contactForm?: boolean;
  /** Created unpublished: the owner fills it in and publishes it (its link stays hidden till then). */
  draft?: boolean;
  /** Wording that is fine to show shoppers as is. Used, and the page published, when a theme asks for it. */
  liveBody?: (store: { name: string; email: string; description: string }) => string[];
}

// Offer pages are drafts: shoppers never see this note, and no offer is implied until the owner
// writes one and publishes the page.
const placeholder = (what: string) => [`Add your ${what} details here, then publish this page.`];

const contactLine = (email: string, lead: string) => (email ? `${lead} ${email}.` : "");

/** Honest starter text per sample label (keys are the labels themes ship with). */
const STARTER_COPY: Record<string, StarterCopy> = {
  Delivery: {
    slug: "delivery",
    body: ({ name, email }) => [
      `Delivery options and costs for ${name} orders are shown at checkout for your address.`,
      contactLine(email, "Questions about a delivery? Email us at"),
    ],
  },
  "Return Policy": {
    slug: "return-policy",
    body: ({ email }) => [
      "Need to return something? Get in touch with your order number and we will explain the next steps.",
      contactLine(email, "Email us at"),
    ],
  },
  "Gift Card": {
    slug: "gift-card",
    body: () => placeholder("gift card"),
    draft: true,
  },
  "Loyalty Program": {
    slug: "loyalty-program",
    body: () => placeholder("loyalty program"),
    draft: true,
  },
  "About Us": {
    slug: "about-us",
    body: ({ name, email, description }) => [
      description || `Welcome to ${name}.`,
      contactLine(email, "Want to know more? Email us at"),
    ],
  },
  Reviews: {
    slug: "reviews",
    body: ({ name, email }) => [
      `Bought from ${name}? We would love to hear what you think.`,
      contactLine(email, "Send your feedback to"),
    ],
  },
  // Generic set for every theme (created as drafts; see DEFAULT_STARTER_PAGES).
  About: {
    slug: "about",
    body: ({ name }) => [`Tell customers about ${name} here: who you are and what you sell. Then publish this page.`],
    liveBody: ({ name, description }) => [description || `Welcome to ${name}.`],
    draft: true,
  },
  Contact: {
    slug: "contact",
    body: () => ["Use the form to send us a message."],
    liveBody: () => ["Use the form to send us a message."],
    contactForm: true,
    draft: true,
  },
  Work: {
    slug: "work",
    body: ({ name }) => [`Show the projects ${name} has delivered here. Then publish this page.`],
    liveBody: ({ name }) => [`Projects by ${name}.`],
    draft: true,
  },
  Services: {
    slug: "services",
    body: () => ["Describe your services here, then publish this page."],
    liveBody: ({ name }) => [`Services from ${name}.`],
    draft: true,
  },
  "Shipping & Returns": {
    slug: "shipping-and-returns",
    body: () => ["Add your delivery and returns details here, then publish this page."],
    draft: true,
  },
  "Privacy Policy": {
    slug: "privacy-policy",
    body: () => ["Add your privacy policy here, then publish this page."],
    draft: true,
  },
  Contacts: {
    slug: "contacts",
    body: () => ["Use the form to send us a message."],
    contactForm: true,
  },
  Stores: {
    slug: "stores",
    body: ({ name, email }) => [
      `Shop ${name} online at any time.`,
      contactLine(email, "Questions about visiting us in person? Email us at"),
    ],
  },
};

export const STARTER_PAGE_LABELS = Object.keys(STARTER_COPY);

/**
 * Pages every store should have, for themes that list no `starterPages` of their own. Always
 * drafts (the owner fills them in and publishes), and only made on plans without a page limit,
 * so they never use up the few pages a small plan allows.
 */
export const DEFAULT_STARTER_PAGES: readonly string[] = ["About", "Contact", "Shipping & Returns", "Privacy Policy"];

export interface StarterPageDraft {
  title: string;
  slug: string;
  content: string;
  /** Created unpublished (offer pages the owner must fill in first). */
  draft?: boolean;
  /** The page is a contact form; `email` is the store's public contact email or "". */
  contactForm?: { email: string };
}

/** The starter page for one sample label, or null when no starter text exists for it. */
export function starterPageDraft(label: string, store: StarterStore, publish = false): StarterPageDraft | null {
  const copy = STARTER_COPY[label];
  if (!copy) return null;
  const name = (store.name ?? "").trim() || "our store";
  const email = (store.contact_email ?? "").trim();
  const description = (store.description ?? "").trim();
  const live = publish && Boolean(copy.liveBody);
  const content = (live ? copy.liveBody! : copy.body)({ name, email, description }).filter(Boolean).join("\n");
  const draft = copy.draft && !live;
  return { title: label, slug: copy.slug, content, ...(copy.contactForm ? { contactForm: { email } } : {}), ...(draft ? { draft: true } : {}) };
}

/**
 * The pages to create: one per label the store has no page for (by title, slug or alias,
 * published or not) whose slug is free, capped at `room` pages. Pure, for unit tests.
 */
export function planStarterPages(
  labels: readonly string[],
  existing: StorePageRef[],
  store: StarterStore,
  room: number | null = null,
  publish = false
): StarterPageDraft[] {
  const taken = new Set(existing.map((p) => (p.slug ?? "").toLowerCase()));
  const known = [...existing];
  const out: StarterPageDraft[] = [];
  for (const label of labels) {
    if (room !== null && out.length >= room) break;
    if (findStorePageFor(label, known)) continue;
    const draft = starterPageDraft(label, store, publish);
    if (!draft || taken.has(draft.slug)) continue;
    out.push(draft);
    taken.add(draft.slug);
    known.push({ title: draft.title, slug: draft.slug });
  }
  return out;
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
  opts: { unlimitedPlansOnly?: boolean; publish?: boolean } = {}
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
    const drafts = planStarterPages(labels, existing, store, room, Boolean(opts.publish));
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
