/**
 * Starter page text and the rules for which starter pages a theme gets. Pure and import-free, so
 * the editor (browser), the theme contract (plain Node) and the server all share one copy.
 * Creating the pages in the database is in ./starterPages.ts.
 */

export interface StarterStore {
  name?: string | null;
  contact_email?: string | null;
  description?: string | null;
}

export interface StarterCopy {
  slug: string;
  body: (store: { name: string; email: string; description: string }) => string[];
  /** The page is one contact form section, its text as the form's intro. */
  contactForm?: boolean;
  /** Created unpublished: the owner fills it in and publishes it (its link stays hidden till then). */
  draft?: boolean;
  /** Wording that is fine to show visitors as is. Used, and the page published, when a theme asks for it. */
  liveBody?: (store: { name: string; email: string; description: string }) => string[];
}

// Offer pages are drafts: visitors never see this note, and no offer is implied until the owner
// writes one and publishes the page.
const placeholder = (what: string) => [`Add your ${what} details here, then publish this page.`];

const contactLine = (email: string, lead: string) => (email ? `${lead} ${email}.` : "");

/** Honest starter text per sample label (keys are the labels themes ship with). */
export const STARTER_COPY: Record<string, StarterCopy> = {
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
  Menu: {
    slug: "menu",
    body: ({ name }) => [`Browse the menu at ${name}.`],
    liveBody: ({ name }) => [`Menu at ${name}.`],
  },
  "Visit & Book": {
    slug: "visit",
    body: ({ name }) => [`Find opening hours, directions and table booking requests for ${name}.`],
    liveBody: ({ name }) => [`Visit ${name}.`],
  },
  // Every website on a plan with the blog gets this page (BLOG_STARTER_LABEL). /blog draws the posts;
  // the page row is what the owner sees in Pages and uses to show or hide the blog.
  Blog: {
    slug: "blog",
    body: ({ name }) => [`News and stories from ${name}.`],
    liveBody: ({ name }) => [`News and stories from ${name}.`],
  },
  "Shipping & Returns": {
    slug: "shipping-and-returns",
    body: () => ["Add your delivery and returns details here, then publish this page."],
    // No promise of its own: the real rates show in the bag, and returns questions go to the contact page.
    liveBody: () => ["Delivery options and prices are shown in your bag before you pay.", "Questions about an order or a return? Send us a message on the contact page."],
    draft: true,
  },
  FAQ: {
    slug: "faq",
    body: () => ["Add your frequently asked questions here, then publish this page."],
    liveBody: ({ name }) => [`Have a question about ${name}? Send us a message on the contact page and we will reply by email.`],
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

/**
 * Starter pages that only make sense for a shop (orders, delivery, returns, a shop policy).
 * A website never gets these, and a website theme may not list them.
 */
export const SHOP_ONLY_STARTER_LABELS: readonly string[] = [
  "Shipping & Returns",
  "Privacy Policy",
  "Delivery",
  "Return Policy",
  "Gift Card",
  "Loyalty Program",
  "Reviews",
  "Stores",
];

/** Addresses of the shop-only starter pages. */
export const SHOP_ONLY_STARTER_SLUGS: readonly string[] = SHOP_ONLY_STARTER_LABELS.map((l) => STARTER_COPY[l].slug);

/** The starter pages of a website theme that lists none of its own. */
export const WEBSITE_DEFAULT_STARTER_PAGES: readonly string[] = ["About", "Contact"];

/**
 * The Blog page (founder, 15 Dec 2026): part of every website theme, current and future. A theme
 * never lists it; a website gets it when its plan includes the blog (Website + Blog and up).
 */
export const BLOG_STARTER_LABEL = "Blog";

export interface StarterTheme {
  starterPages?: readonly string[];
  websiteOnly?: boolean;
  publishStarterPages?: boolean;
}

/**
 * Which starter pages a theme gets when it is applied, and whether they are published.
 * A website theme never gets a shop-only page, even when it lists one by mistake
 * (the theme contract fails on that, too).
 */
export function starterLabelsFor(theme: StarterTheme | null | undefined): {
  labels: readonly string[];
  publish: boolean;
  /** The generic set: drafts, only on plans without a page limit. */
  generic: boolean;
} {
  const own = theme?.starterPages?.length ? theme.starterPages : null;
  const website = Boolean(theme?.websiteOnly);
  const base = own ?? (website ? WEBSITE_DEFAULT_STARTER_PAGES : DEFAULT_STARTER_PAGES);
  const labels = website ? base.filter((l) => !SHOP_ONLY_STARTER_LABELS.includes(l)) : base;
  return { labels, publish: own ? Boolean(theme?.publishStarterPages) : false, generic: !own };
}

export interface StarterPageDraft {
  title: string;
  slug: string;
  content: string;
  /** Created unpublished (offer pages the owner must fill in first). */
  draft?: boolean;
  /** The page is a contact form; `email` is the store's public contact email or "". */
  contactForm?: { email: string };
}

/**
 * The starter page for one sample label, or null when no starter text exists for it.
 * `website` names an unnamed website "our website" instead of "our store".
 */
export function starterPageDraft(
  label: string,
  store: StarterStore,
  publish = false,
  website = false
): StarterPageDraft | null {
  const copy = STARTER_COPY[label];
  if (!copy) return null;
  const name = (store.name ?? "").trim() || (website ? "our website" : "our store");
  const email = (store.contact_email ?? "").trim();
  const description = (store.description ?? "").trim();
  const live = publish && Boolean(copy.liveBody);
  const content = (live ? copy.liveBody! : copy.body)({ name, email, description }).filter(Boolean).join("\n");
  const draft = copy.draft && !live;
  return { title: label, slug: copy.slug, content, ...(copy.contactForm ? { contactForm: { email } } : {}), ...(draft ? { draft: true } : {}) };
}

/**
 * A shop-only starter page exactly as the generic starter made it: still unpublished, one part
 * holding the starter text. Older websites have these from before websites stopped getting them;
 * the editor hides their tabs. A page the owner published or wrote in keeps its tab.
 */
export function isUntouchedShopStarterDraft(page: {
  slug?: unknown;
  title?: unknown;
  is_published?: boolean | null;
  content_json?: unknown;
  sections?: unknown;
}): boolean {
  if (page.is_published === true) return false;
  const label = SHOP_ONLY_STARTER_LABELS.find((l) => STARTER_COPY[l].slug === String(page.slug ?? ""));
  if (!label || String(page.title ?? "") !== label) return false;
  const parts = Array.isArray(page.content_json) ? page.content_json : Array.isArray(page.sections) ? page.sections : null;
  if (!parts) return true; // listed without its parts: nothing to show it was edited
  if (parts.length !== 1) return false;
  const part = parts[0] as Record<string, unknown> | null;
  const text = starterPageDraft(label, {})?.content ?? "";
  return Boolean(part) && String(part!.content ?? "").trim() === text && String(part!.heading ?? label) === label;
}
