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
  if (isPreview) {
    if (content.trust && Array.isArray(content.trust.items) && content.trust.items[1] && !content.trust.items[1].title) {
      content.trust.items = content.trust.items.map((item: Section, idx: number) =>
        idx === 1 ? { ...item, title: "4.9 from 120 reviews" } : item
      );
    }
    if (content.reviews_quote && !content.reviews_quote.ratingSummary) {
      content.reviews_quote.ratingSummary = "4.9 from 120 reviews (demo)";
    }
  } else {
    if (storeName && content.header && content.header.brandName === demo.header.brandName) {
      content.header.brandName = storeName;
    }
    if (content.header && content.header.emergencyPhone === demo.header.emergencyPhone) {
      content.header.emergencyPhone = "";
    }
    if (content.hero) {
      if (content.hero.callPhone === demo.hero.callPhone) content.hero.callPhone = "";
      if (content.hero.callLabel === demo.hero.callLabel) content.hero.callLabel = "";
    }
    if (content.services_page) {
      if (content.services_page.stripPhone === demo.services_page?.stripPhone) {
        content.services_page.stripPhone = "";
      }
      if (content.services_page.stripButtonLabel === demo.services_page?.stripButtonLabel) {
        content.services_page.stripButtonLabel = "";
      }
    }
    if (content.trust && Array.isArray(content.trust.items)) {
      const demoItems = Array.isArray(demo.trust?.items) ? (demo.trust.items as Section[]) : [];
      const sampleClaimTitles = new Set(
        demoItems
          .filter((d) => d?.claim && d.title)
          .map((d) => String(d.title).trim())
      );
      sampleClaimTitles.add("4.9 from 120 reviews");
      const sampleClaimSubtitles = new Set(
        demoItems
          .filter((d) => d?.claim && d.subtitle)
          .map((d) => String(d.subtitle).trim())
      );
      content.trust.items = (content.trust.items as Section[])
        .filter((item) => item && !item.hidden)
        .map((item) => {
          if (!item.claim) return item;
          const rawTitle = String(item.title ?? "").trim();
          const rawSub = String(item.subtitle ?? "").trim();
          const title = sampleClaimTitles.has(rawTitle) ? "" : item.title;
          const subtitle = sampleClaimSubtitles.has(rawSub) ? "" : item.subtitle;
          return { ...item, title, subtitle };
        })
        .filter((item) => String(item.title ?? "").trim() || String(item.subtitle ?? "").trim());
    }
    if (content.reviews_quote) {
      if (content.reviews_quote.ratingSummary === demo.reviews_quote?.ratingSummary) {
        content.reviews_quote.ratingSummary = "";
      }
      if (content.reviews_quote.urgentNote === demo.reviews_quote?.urgentNote) {
        content.reviews_quote.urgentNote = "";
      }
      if (Array.isArray(content.reviews_quote.items)) {
        const demoReviews = Array.isArray(demo.reviews_quote?.items) ? (demo.reviews_quote.items as Section[]) : [];
        const sampleQuotes = new Set(
          demoReviews.filter((d) => d?.quote).map((d) => String(d.quote).trim())
        );
        const sampleAuthors = new Set(
          demoReviews.filter((d) => d?.author).map((d) => String(d.author).trim())
        );
        const sampleLocations = new Set(
          demoReviews.filter((d) => d?.location).map((d) => String(d.location).trim())
        );
        content.reviews_quote.items = (content.reviews_quote.items as Section[])
          .filter((item) => {
            if (!item || item.hidden) return false;
            if (!item.claim) return true;
            return !sampleQuotes.has(String(item.quote ?? "").trim());
          })
          .map((item) => {
            if (!item.claim) return item;
            const author = sampleAuthors.has(String(item.author ?? "").trim()) ? "" : item.author;
            const location = sampleLocations.has(String(item.location ?? "").trim()) ? "" : item.location;
            return { ...item, author, location };
          });
      }
    }
    if (content.footer) {
      if (storeName && content.footer.brandName === demo.footer.brandName) {
        content.footer.brandName = storeName;
      }
      if (storeName && content.footer.copyright === demo.footer.copyright) {
        content.footer.copyright = `© ${new Date().getFullYear()} ${storeName}`;
      }
      if (content.footer.phone === demo.footer.phone) content.footer.phone = "";
      if (content.footer.email === demo.footer.email) content.footer.email = email;
      if (content.footer.area === demo.footer.area) content.footer.area = "";
      if (content.footer.hours === demo.footer.hours) content.footer.hours = "";
    }
  }
  return content;
}
