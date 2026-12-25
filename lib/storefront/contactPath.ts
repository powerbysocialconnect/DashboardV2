import { findStorePageFor, type StorePageRef } from "@/lib/themes/samplePageLinks";

export interface StorePageContactRow extends StorePageRef {
  is_published?: boolean | null;
  content_json?: unknown;
}

export interface LayoutSectionLike {
  id?: unknown;
  type?: unknown;
  enabled?: unknown;
}

function hasEnabledContactForm(sections: unknown): LayoutSectionLike | null {
  if (!Array.isArray(sections)) return null;
  for (const raw of sections) {
    if (!raw || typeof raw !== "object") continue;
    const sec = raw as LayoutSectionLike;
    if (sec.type === "contact_form" && sec.enabled !== false) return sec;
  }
  return null;
}

/**
 * Resolves the relative storefront path to a store's live Contact us page or homepage contact section,
 * or null when the store has neither switched on (so buyers never see a dead "Contact store" link).
 */
export function resolveStoreContactPath(
  pages: StorePageContactRow[] | null | undefined,
  homepageLayout: unknown
): string | null {
  const published = (pages ?? []).filter((p) => p && p.is_published !== false && typeof p.slug === "string" && p.slug.trim());
  const withForm = published.find((p) => hasEnabledContactForm(p.content_json));
  if (withForm) return `/${withForm.slug.replace(/^\/+/, "")}`;

  const byLabel = findStorePageFor("Contacts", published);
  if (byLabel?.slug) return `/${byLabel.slug.replace(/^\/+/, "")}`;

  const homeContact = hasEnabledContactForm(homepageLayout);
  if (homeContact) {
    const id = typeof homeContact.id === "string" && homeContact.id.trim() ? homeContact.id.trim() : "contact";
    return `/#${encodeURIComponent(id)}`;
  }

  return null;
}
