/**
 * Theme sample links ("Delivery", "Contacts", "Privacy Policy", ...) ship with a
 * placeholder URL so a new store looks like the theme demo. When the store has its
 * own page for that label, the link opens it instead. Merchant-set URLs are never
 * changed: only the placeholder is swapped.
 */
export interface StorePageRef {
  title: string;
  slug: string;
}

const norm = (v: string) =>
  v
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Other page names a sample label may match (all normalised). */
const ALIASES: Record<string, string[]> = {
  delivery: ["shipping", "delivery information", "shipping policy", "delivery policy"],
  "return policy": ["returns", "refund policy", "refunds", "returns policy", "returns and refunds"],
  "about us": ["about", "our story", "about the company"],
  contacts: ["contact", "contact us"],
  "privacy policy": ["privacy", "privacy notice"],
  "user agreement": ["terms", "terms of service", "terms and conditions", "terms of use"],
  "public offer": ["terms of sale", "terms and conditions of sale", "offer"],
  stores: ["store locator", "our stores", "find a store"],
  "gift card": ["gift cards"],
  "loyalty program": ["loyalty", "loyalty programme", "rewards"],
  "site map": ["sitemap"],
};

/**
 * One combined page covers both Delivery and Return Policy, but the two stay separate from each
 * other (an existing Delivery page must not stand in for a Return Policy label).
 */
const COMBINED = { key: "shipping and returns", covers: ["delivery", "return policy"] };

export function isSamplePlaceholder(url: unknown, placeholder = "/#footer"): boolean {
  return typeof url === "string" && url.trim() === placeholder;
}

/** The store page for a sample label, or null when the store has none. */
export function findStorePageFor(label: string, pages: StorePageRef[]): StorePageRef | null {
  const key = norm(label);
  if (!key) return null;
  const wanted = new Set([key, ...(ALIASES[key] ?? [])]);
  if (key === COMBINED.key) COMBINED.covers.forEach((c) => (ALIASES[c] ?? []).concat(c).forEach((a) => wanted.add(a)));
  if (COMBINED.covers.includes(key)) wanted.add(COMBINED.key);
  // Aliases work both ways: a "Gift Cards" tab finds the "Gift Card" page too.
  for (const [base, aliases] of Object.entries(ALIASES)) {
    if (aliases.includes(key)) {
      wanted.add(base);
      for (const a of aliases) wanted.add(a);
    }
  }
  for (const p of pages) {
    if (!p?.slug) continue;
    if (wanted.has(norm(p.title ?? "")) || wanted.has(norm(p.slug))) return p;
  }
  return null;
}

/** Placeholder URL -> "/<slug>" of a matching store page; any other URL is returned unchanged. */
export function resolveSampleLink(
  link: { label?: unknown; url?: unknown },
  pages: StorePageRef[],
  placeholder = "/#footer"
): string {
  const url = typeof link.url === "string" ? link.url : "";
  if (!isSamplePlaceholder(url, placeholder)) return url;
  const page = findStorePageFor(typeof link.label === "string" ? link.label : "", pages);
  return page ? `/${page.slug.replace(/^\/+/, "")}` : url;
}
