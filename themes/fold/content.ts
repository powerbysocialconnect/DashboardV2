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

const OLD_STATS = [
  { number: "6 years", label: "Open" },
  { number: "840", label: "Cups a week" },
  { number: "4.8", label: "Google rating" },
];

/** The sample staff older Fold websites still have saved; they never show on a live website. */
const OLD_TEAM = [
  { name: "Maya Patel", role: "Head barista" },
  { name: "Ellis Clarke", role: "Kitchen lead" },
  { name: "Ruth Morgan", role: "Front of house" },
];

/** The sample words Fold shipped with before 28 Dec 2026. */
const OLD_SAMPLES: OldSamples = {
  story: { stats: OLD_STATS, statsNote: "Sample café figures" },
  about_story: { stats: OLD_STATS, statsNote: "Sample café figures" },
  menu_preview: { eyebrow: "From the kitchen · Sample menu" },
  menu_hero: { eyebrow: "Sample menu · Fold Café" },
  gallery: { followLabel: "Follow @foldcafe" },
  reviews: {
    eyebrow: "What people say · Sample reviews",
    ratingNumber: "4.8",
    ratingCount: "126 sample Google reviews",
    ratingNote: "Illustrative rating",
    items: [
      { quote: "I came for a quick flat white and stayed for the rösti. Get a seat by the window if you can." },
      { quote: "A proper bacon roll and a coffee before the bus. Just the job." },
      { quote: "The pear granola tastes like someone makes it at home." },
      { quote: "Met my sister for lunch and we both ordered the toastie again the following week." },
      { quote: "Lovely staff and a really good flat white. I'll be back." },
    ],
  },
  about_team: { eyebrow: "Sample team" },
  visit_map: { caption: "Illustrative map · Sample location" },
  footer: { note: "Sample contact details" },
};

type LiveStore = { name?: string | null; contact_email?: string | null };

/**
 * Ready out of the box (Founder rule, 28 Dec 2026):
 * Demo, editor preview and a fresh live website share the same safe sample content.
 * Only brand name, copyright, map pin label and contact email fall back to the website's own details.
 * The sample phone number, address and staff never show on a live website.
 */
const SAMPLE_CAFE = "Fold Café";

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

  if (isPreview) return content;

  // 4.8 is only the sample score while its sample count is still there; an owner's own 4.8 stays.
  const ownRating = String(content.reviews?.ratingCount ?? "").trim() !== "126 sample Google reviews";
  const rating = content.reviews?.ratingNumber;
  swapOldSamples(content, demo, OLD_SAMPLES);
  if (ownRating && content.reviews) content.reviews.ratingNumber = rating;
  if (Array.isArray(content.about_team?.members)) {
    content.about_team.members = content.about_team.members.filter(
      (m: Section) => m && !OLD_TEAM.some((d) => d.name === m.name && d.role === m.role)
    );
  }

  const siteName = (store.name ?? "").trim();
  const email = (store.contact_email ?? "").trim();

  // Untouched samples only: an owner's own words stay, and a field the owner emptied stays empty.
  if (content.header?.brandName === demo.header.brandName) content.header.brandName = siteName;
  if (content.hero?.wordmark === demo.hero.wordmark) content.hero.wordmark = siteName;
  if (content.footer?.brandName === demo.footer.brandName) content.footer.brandName = siteName;
  if (content.footer?.copyrightText === demo.footer.copyrightText) {
    content.footer.copyrightText = siteName ? `© ${new Date().getFullYear()} ${siteName}` : "";
  }
  if (siteName) {
    if (content.visit_map?.pinLabel === demo.visit_map.pinLabel) content.visit_map.pinLabel = siteName;
    // The other untouched lines that name the sample café ("Our menu · Fold Café") say the website's name.
    for (const [id, values] of Object.entries(demo)) {
      for (const [key, words] of Object.entries(values)) {
        if (typeof words === "string" && words.includes(SAMPLE_CAFE) && content[id]?.[key] === words) {
          content[id][key] = words.replaceAll(SAMPLE_CAFE, siteName);
        }
      }
    }
  }
  if (content.visit_booking && content.visit_booking.cardEmail === demo.visit_booking.cardEmail) {
    content.visit_booking.cardEmail = email;
  }
  blankSampleContacts(theme, content);

  return content;
}
