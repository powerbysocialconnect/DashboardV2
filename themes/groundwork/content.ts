/**
 * Section values for the renderers. Founder rule, 15 Dec 2026: every store and website comes with
 * sample data, so a new owner edits real-looking sections instead of filling empty ones. The demo,
 * the editor preview and a fresh live site therefore show the same sample words, items and photos.
 * Two things stay real: the sample designer's name gives way to the website's own name, and the
 * made-up contact details stay in the demo and the editor. The contact email is the owner's own
 * address, or nothing until there is one; the phone number and the place wait for the owner's.
 */
import theme from "./definition";
import { swapOldSamples, type OldSamples } from "../../lib/themes/oldSamples";
import { blankSampleContacts } from "../../lib/themes/sampleContact";

export type Section = Record<string, any>;
export type Content = Record<string, Section>;

export function defaultContent(): Content {
  const out: Content = {};
  for (const def of theme.editableSections) {
    const values: Section = { id: def.id, type: def.type, enabled: def.defaultEnabled !== false };
    for (const f of def.fields) values[f.key] = f.defaultValue;
    out[def.id] = values;
  }
  return out;
}

/** The invented clients, figures and reviews Portfolio shipped with before 28 Dec 2026. */
const OLD_SAMPLES: OldSamples = {
  clients: {
    label: "Selected clients",
    items: [{ name: "northkind" }, { name: "FIELDLINE" }, { name: "low tide" }, { name: "SUNDOWN" }],
  },
  band: {
    stats: [
      { value: "8 years", label: "in design" },
      { value: "30+", label: "projects" },
      { value: "12", label: "industries" },
    ],
  },
  reviews: {
    items: [
      { quote: "“Nina took a rough idea and made it feel like a real brand.”" },
      { quote: "“Every decision made the work easier for us to use.”" },
    ],
  },
};

type LiveStore = { name?: string | null; contact_email?: string | null };

/** Sample words that name the sample designer, and what a real website says until its owner writes their own. */
const UNNAMED: Array<[string, string, string]> = [
  ["hero", "photoAlt", "Portrait of the designer"],
  ["about_intro", "text", "I’m an independent designer. I turn a clear idea into a visual identity that makes sense on a shelf, on a screen and everywhere in between."],
  ["about_intro", "photoAlt", "The designer at their desk"],
  ["about_page", "title", "Hi, welcome."],
  ["about_page", "photoAlt", "The designer reviewing printed layouts"],
];

/** The website's own name wherever the sample designer's name is still untouched. */
function applyOwnName(content: Content, demo: Content, siteName: string) {
  const same = (id: string, key: string) => content[id]?.[key] === demo[id]?.[key];
  if (siteName) {
    const loud = siteName.toUpperCase();
    if (same("header", "brandName")) content.header.brandName = loud;
    if (same("hero", "firstName") && same("hero", "lastName")) {
      const [first, ...rest] = loud.split(/\s+/);
      content.hero.firstName = first;
      content.hero.lastName = rest.join(" ");
    }
  }
  for (const [id, key, words] of UNNAMED) if (content[id] && same(id, key)) content[id][key] = words;
}

export function resolveContent(
  stored: unknown[] | undefined,
  { isPreview, store }: { isPreview: boolean; store: LiveStore }
): Content {
  const demo = defaultContent();
  const content: Content = {};
  const saved = (Array.isArray(stored) ? stored : []) as Section[];
  for (const [id, values] of Object.entries(demo)) {
    content[id] = { ...values, ...saved.find((s) => s && s.id === id) };
  }
  if (!isPreview) {
    // The headings follow only when every row was still a sample: an owner's own clients or reviews keep theirs.
    const before = { clients: content.clients?.items, reviews: content.reviews?.items };
    const ownClients = content.clients?.label;
    applyOwnName(content, demo, (store.name ?? "").trim());
    swapOldSamples(content, demo, OLD_SAMPLES);
    const allSwapped = (was: unknown, now: unknown) =>
      Array.isArray(was) && Array.isArray(now) && was.length > 0 && was.every((row) => !now.includes(row));
    if (content.clients && !allSwapped(before.clients, content.clients.items)) content.clients.label = ownClients;
    if (content.reviews && allSwapped(before.reviews, content.reviews.items)) {
      if (content.reviews.eyebrow === "Reviews") content.reviews.eyebrow = demo.reviews.eyebrow;
      if (content.reviews.title === "Kind words.") content.reviews.title = demo.reviews.title;
    }
  }
  const email = (store.contact_email ?? "").trim();
  if (!isPreview && email && content.contact_page && content.contact_page.email === demo.contact_page.email) {
    content.contact_page.email = email;
  }
  if (!isPreview) blankSampleContacts(theme, content);
  return content;
}
