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
    // Replace legacy saved demo/claim trust & review items (from pre-28-Dec sites) at render time with safe neutral defaults
    if (content.trust && Array.isArray(content.trust.items) && Array.isArray(demo.trust?.items)) {
      content.trust.items = content.trust.items.map((item: Section, idx: number) => {
        if (!item) return item;
        if (String(item.title ?? "").trim() === "Fixed prices agreed first") {
          return { ...item, title: "Clear quotes explained first" };
        }
        const isLegacy =
          item.claim === true ||
          item.claim === "true" ||
          /000000\s*\(demo\)|demo availability|sample rating|same-day call-outs/i.test(
            `${item.title ?? ""} ${item.subtitle ?? ""}`
          );
        return isLegacy
          ? (demo.trust.items[idx] ?? { icon: "check", title: "Clear quotes", subtitle: "Explained before starting", claim: false })
          : item;
      });
    }
    if (
      content.service_detail &&
      typeof content.service_detail.availabilityNote === "string" &&
      /same-day call-outs|\(demo\)/i.test(content.service_detail.availabilityNote)
    ) {
      content.service_detail.availabilityNote = demo.service_detail?.availabilityNote ?? "Call to check availability";
    }
    if (content.reviews_quote && Array.isArray(content.reviews_quote.items) && Array.isArray(demo.reviews_quote?.items)) {
      const hadLegacy = content.reviews_quote.items.some(
        (item: Section) =>
          item && (item.claim === true || item.claim === "true" || item.isDemo === true || item.isDemo === "true")
      );
      if (hadLegacy) {
        content.reviews_quote.items = content.reviews_quote.items.map((item: Section, idx: number) =>
          item && (item.claim === true || item.claim === "true" || item.isDemo === true || item.isDemo === "true")
            ? (demo.reviews_quote.items[idx] ?? { quote: "Every fault is checked first and explained clearly before work starts.", author: "Clear repairs", location: "", claim: false })
            : item
        );
        if (content.reviews_quote.eyebrow === "REVIEWS & QUOTES") content.reviews_quote.eyebrow = demo.reviews_quote.eyebrow;
        if (content.reviews_quote.title === "What customers say") content.reviews_quote.title = demo.reviews_quote.title;
        if (String(content.reviews_quote.ratingSummary ?? "").trim()) content.reviews_quote.ratingSummary = "";
      }
    }
    // Never show placeholder UK drama/demo 01632 960 214 phone numbers on a live website
    for (const sec of Object.values(content)) {
      if (!sec || typeof sec !== "object") continue;
      for (const [k, v] of Object.entries(sec)) {
        if (typeof v === "string" && /\b01632\s*960\s*214\b/.test(v)) {
          sec[k] = "";
        }
      }
    }

    if (storeName && content.header && content.header.brandName === demo.header.brandName) {
      content.header.brandName = storeName;
    }
    if (content.footer) {
      if (storeName && content.footer.brandName === demo.footer.brandName) {
        content.footer.brandName = storeName;
      }
      if (storeName && content.footer.copyright === demo.footer.copyright) {
        content.footer.copyright = `© ${new Date().getFullYear()} ${storeName}`;
      }
      if (email && content.footer.email === demo.footer.email) {
        content.footer.email = email;
      }
    }
    if (content.about_page) {
      if (content.about_page.intro === demo.about_page?.intro) {
        content.about_page.intro = storeName
          ? `Meet the team behind ${storeName}.`
          : "Meet the team behind our work.";
      }
      if (Array.isArray(content.about_page.team)) {
        content.about_page.team = content.about_page.team.filter(
          (member: Section) =>
            member &&
            member.claim !== true &&
            member.claim !== "true" &&
            !/sample team member/i.test(String(member.role ?? ""))
        );
      }
    }
    if (content.blog_post_page && typeof content.blog_post_page.meta === "string") {
      content.blog_post_page.meta = content.blog_post_page.meta.replace(/\s*·\s*[^·]*\(sample\)/gi, "").trim();
    }
    if (email && content.contact_page && content.contact_page.emailValue === demo.contact_page.emailValue) {
      content.contact_page.emailValue = email;
    }
  }
  return content;
}
