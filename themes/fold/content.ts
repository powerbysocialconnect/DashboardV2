import theme from "./definition";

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

type LiveStore = { name?: string | null; contact_email?: string | null };

function sameList(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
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

  if (isPreview) return content;

  const siteName = (store.name ?? "").trim();
  const email = (store.contact_email ?? "").trim();

  // Brand name and copyright fall back to the website's own name when untouched.
  if (siteName) {
    if (content.header?.brandName === demo.header.brandName) content.header.brandName = siteName;
    if (content.hero?.wordmark === demo.hero.wordmark) content.hero.wordmark = siteName;
    if (content.footer?.brandName === demo.footer.brandName) content.footer.brandName = siteName;
    if (content.footer?.copyrightText === demo.footer.copyrightText) {
      content.footer.copyrightText = `© ${new Date().getFullYear()} ${siteName}`;
    }
  }

  // Hide untouched sample claims (stats, reviews, rating, team, sample address/phone/email) on a live site.
  if (content.story && sameList(content.story.stats, demo.story.stats)) {
    content.story.stats = [];
    if (content.story.statsNote === demo.story.statsNote) content.story.statsNote = "";
  }
  if (content.about_story && sameList(content.about_story.stats, demo.about_story.stats)) {
    content.about_story.stats = [];
    if (content.about_story.statsNote === demo.about_story.statsNote) content.about_story.statsNote = "";
  }
  if (content.reviews) {
    if (content.reviews.ratingNumber === demo.reviews.ratingNumber) content.reviews.ratingNumber = "";
    if (content.reviews.ratingCount === demo.reviews.ratingCount) content.reviews.ratingCount = "";
    if (content.reviews.ratingNote === demo.reviews.ratingNote) content.reviews.ratingNote = "";
    if (sameList(content.reviews.items, demo.reviews.items)) content.reviews.items = [];
  }
  if (content.about_team && sameList(content.about_team.members, demo.about_team.members)) {
    content.about_team.members = [];
  }
  if (content.footer) {
    if (content.footer.addressLine1 === demo.footer.addressLine1) content.footer.addressLine1 = "";
    if (content.footer.addressLine2 === demo.footer.addressLine2) content.footer.addressLine2 = "";
    if (content.footer.phone === demo.footer.phone) content.footer.phone = "";
    if (content.footer.hoursLine1 === demo.footer.hoursLine1) content.footer.hoursLine1 = "";
    if (content.footer.hoursLine2 === demo.footer.hoursLine2) content.footer.hoursLine2 = "";
    if (content.footer.note === demo.footer.note) content.footer.note = "";
  }
  if (content.visit_booking && content.visit_booking.cardEmail === demo.visit_booking.cardEmail) {
    content.visit_booking.cardEmail = email;
  }

  return content;
}
