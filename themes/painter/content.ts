import { getSamplePack, toWebsiteSectionDefaults, type WebsiteSamplePack } from "@/lib/themes/sample-packs";
import theme from "./definition";

export type Section = Record<string, any>;
export type Content = Record<string, Section>;

export function painterSampleDefaults() {
  return toWebsiteSectionDefaults(getSamplePack("painter") as WebsiteSamplePack);
}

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

/**
 * Ready out of the box (Founder rule, 28 Dec 2026):
 * Demo, editor preview and a fresh live website share the same safe sample content.
 * Only brand name, copyright and contact email fall back to the website's own details.
 */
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
  const email = (store.contact_email ?? "").trim();
  const storeName = (store.name ?? "").trim();
  if (!isPreview) {
    // Replace legacy saved demo/claim items (from pre-28-Dec stores) at render time with safe neutral defaults
    if (content.trust && Array.isArray(content.trust.items) && Array.isArray(demo.trust?.items)) {
      content.trust.items = content.trust.items.map((item: Section, idx: number) =>
        item && (item.isDemo === true || item.isDemo === "true" || item.claim === true || item.claim === "true")
          ? (demo.trust.items[idx] ?? { title: "Clear scope", subtitle: "Agreed before starting", claim: false, isDemo: false })
          : item
      );
    }
    if (content.reviews && Array.isArray(content.reviews.items) && Array.isArray(demo.reviews?.items)) {
      const hadLegacyReviews = content.reviews.items.some(
        (item: Section) => item && (item.isDemo === true || item.isDemo === "true" || item.claim === true || item.claim === "true")
      );
      if (hadLegacyReviews) {
        content.reviews.items = content.reviews.items.map((item: Section, idx: number) =>
          item && (item.isDemo === true || item.isDemo === "true" || item.claim === true || item.claim === "true")
            ? (demo.reviews.items[idx] ?? { rating: "", quote: "Careful preparation and tidy work on every room.", author: "OUR APPROACH", location: "", isDemo: false })
            : item
        );
        if (content.reviews.title === "Customer reviews") content.reviews.title = demo.reviews.title;
        if (content.reviews.summaryText === "Sample feedback from local decorating projects") {
          content.reviews.summaryText = demo.reviews.summaryText;
        }
      }
    }
    // The sample phone number never shows on a live website.
    for (const [id, key] of [["header", "emergencyPhone"], ["footer", "phone"], ["contact_page", "phone"]]) {
      if (content[id] && content[id][key] === demo[id]?.[key]) content[id][key] = "";
    }
    if (storeName && content.header && content.header.brandName === demo.header.brandName) {
      content.header.brandName = storeName;
    }
    if (content.footer) {
      if (storeName && content.footer.copyright === demo.footer.copyright) {
        content.footer.copyright = `© ${new Date().getFullYear()} ${storeName}`;
      }
      if (content.footer.email === demo.footer.email) content.footer.email = email;
    }
    if (content.contact_page && content.contact_page.email === demo.contact_page.email) {
      content.contact_page.email = email;
    }
    if (storeName && content.about_page && content.about_page.title === demo.about_page.title) {
      content.about_page.title = storeName;
    }
  }
  return content;
}
