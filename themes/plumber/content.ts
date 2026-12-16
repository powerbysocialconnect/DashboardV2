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
    if (content.service_detail) {
      if (content.service_detail.callPhone === demo.service_detail?.callPhone) {
        content.service_detail.callPhone = "";
      }
      if (content.service_detail.callLabel === demo.service_detail?.callLabel) {
        content.service_detail.callLabel = "";
      }
      if (content.service_detail.availabilityNote === demo.service_detail?.availabilityNote) {
        content.service_detail.availabilityNote = "";
      }
      if (content.service_detail.hoursNote === demo.service_detail?.hoursNote) {
        content.service_detail.hoursNote = "";
      }
    }
    if (content.work_page) {
      if (content.work_page.intro === demo.work_page?.intro) {
        content.work_page.intro = "Plumbing and heating projects.";
      }
      if (content.work_page.compareTitle === demo.work_page?.compareTitle) {
        content.work_page.compareTitle = "";
      }
      if (content.work_page.compareSubtitle === demo.work_page?.compareSubtitle) {
        content.work_page.compareSubtitle = "";
      }
      if (Array.isArray(content.work_page.items)) {
        const neutralWorkTitles: Record<string, string> = {
          "A full bathroom refit": "Bathroom layout",
          "A new kitchen mixer": "Kitchen mixer tap",
          "A compact boiler replacement": "Compact combi boiler",
          "A radiator for a narrow wall": "Column radiator",
          "A family bathroom update": "Freestanding bath",
          "A hard-working utility sink": "Utility sink",
        };
        content.work_page.items = (content.work_page.items as Section[]).map((item) => {
          if (!item) return item;
          const title = String(item.title ?? "").trim();
          return neutralWorkTitles[title] ? { ...item, title: neutralWorkTitles[title] } : item;
        });
      }
    }
    if (content.about_page) {
      if (content.about_page.intro === demo.about_page?.intro) {
        content.about_page.intro = storeName ? `Meet the team behind ${storeName}.` : "Meet the team behind our work.";
      }
      if (content.about_page.storyBody === demo.about_page?.storyBody) {
        content.about_page.storyBody =
          "Share details of your plumbing or heating job and we will let you know how we can help, who will attend and what to expect.";
      }
      if (Array.isArray(content.about_page.values)) {
        content.about_page.values = (content.about_page.values as Section[]).map((v) => {
          if (!v) return v;
          if (String(v.text ?? "").trim() === "Agree the price before work begins.") {
            return { ...v, text: "We explain how the work will be priced before any visit goes ahead." };
          }
          return v;
        });
      }
      if (content.about_page.areaList === demo.about_page?.areaList) {
        content.about_page.areaList = "";
      }
      if (Array.isArray(content.about_page.team)) {
        const demoTeam = Array.isArray(demo.about_page?.team) ? (demo.about_page.team as Section[]) : [];
        const sampleNames = new Set(demoTeam.filter((d) => d?.name).map((d) => String(d.name).trim()));
        content.about_page.team = (content.about_page.team as Section[]).filter((m) => {
          if (!m || m.hidden) return false;
          if (!m.claim) return true;
          return !sampleNames.has(String(m.name ?? "").trim());
        });
      }
    }
    if (content.contact_page) {
      if (content.contact_page.callPhone === demo.contact_page?.callPhone) content.contact_page.callPhone = "";
      if (content.contact_page.callLabel === demo.contact_page?.callLabel) content.contact_page.callLabel = "";
      if (content.contact_page.phoneValue === demo.contact_page?.phoneValue) content.contact_page.phoneValue = "";
      if (content.contact_page.emailValue === demo.contact_page?.emailValue) content.contact_page.emailValue = email;
      if (content.contact_page.hoursValue === demo.contact_page?.hoursValue) content.contact_page.hoursValue = "";
      if (content.contact_page.areaValue === demo.contact_page?.areaValue) content.contact_page.areaValue = "";
      if (content.contact_page.successUrgentNote === demo.contact_page?.successUrgentNote) {
        content.contact_page.successUrgentNote = "";
      }
    }
    if (content.blog_post_page) {
      if (content.blog_post_page.callPhone === demo.blog_post_page?.callPhone) content.blog_post_page.callPhone = "";
      if (content.blog_post_page.callLabel === demo.blog_post_page?.callLabel) content.blog_post_page.callLabel = "";
      if (content.blog_post_page.meta === demo.blog_post_page?.meta) {
        content.blog_post_page.meta = "Guide · 4 min read";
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
          if (!item.claim) {
            if (String(item.title ?? "").trim() === "Fixed prices agreed first") {
              return { ...item, title: "Clear quotes explained first" };
            }
            return item;
          }
          const rawTitle = String(item.title ?? "").trim();
          const rawSub = String(item.subtitle ?? "").trim();
          const title = sampleClaimTitles.has(rawTitle) ? "" : item.title;
          const subtitle = sampleClaimSubtitles.has(rawSub) ? "" : item.subtitle;
          return { ...item, title, subtitle };
        })
        .filter((item) => String(item.title ?? "").trim() || String(item.subtitle ?? "").trim());
    }
    if (content.why_us && content.why_us.intro === demo.why_us?.intro) {
      content.why_us.intro =
        "Speak directly to our team. We explain what we find and tell you what to expect on the day.";
    }
    if (content.faq && Array.isArray(content.faq.items)) {
      const neutralFaqAnswers: Record<string, string> = {
        "Enter your postcode to check the service area for planned work.":
          "Send us a message with your postcode and we will confirm whether we cover your area.",
        "We agree a fixed price or clear call-out rate before any work begins.":
          "We explain how the work will be priced before any visit goes ahead.",
        "Yes, we service combi, system and regular boilers throughout the year.":
          "Get in touch with details of your heating or plumbing job and we will let you know how we can help.",
      };
      content.faq.items = (content.faq.items as Section[]).map((item) => {
        if (!item) return item;
        const ans = String(item.answer ?? "").trim();
        return neutralFaqAnswers[ans] ? { ...item, answer: neutralFaqAnswers[ans] } : item;
      });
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
