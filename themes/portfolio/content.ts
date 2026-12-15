/**
 * Section values for the renderers, and the "demo look, honest words" rule: the demo and the
 * editor preview show the theme's own words; an untouched live site never shows the sample
 * designer's name, clients, figures, reviews, history, contact details or photos.
 */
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

/** What an untouched field shows on a live site. An empty string hides the line. */
function liveWords(store: LiveStore): Record<string, Record<string, unknown>> {
  const name = (store.name ?? "").trim();
  const [first, ...rest] = name.split(/\s+/);
  return {
    header: { brandName: name, tagline: "" },
    hero: {
      eyebrow: "Portfolio", firstName: first ?? "", lastName: rest.join(" "),
      intro: "Selected work and services.", photo: "", photoAlt: "", availability: "",
      role1: "Welcome to", role2: "my portfolio.", basedIn: "", reach: "", tags: "",
    },
    about_intro: {
      title: "About", titleAccent: "this portfolio.", text: "A short introduction is on its way.",
      buttonLabel: "Read more", photo: "", photoAlt: "",
    },
    band: { title: "Work with", titleAccent: "a clear idea.", photo: "", photoAlt: "" },
    cta: { title: "Get in", titleAccent: "touch." },
    about_page: {
      title: "About", titleAccent: "this portfolio.", intro: "A short introduction is on its way.",
      photo: "", photoAlt: "", storyTitle: "The", storyAccent: "story.", story1: "", story2: "",
    },
    skills: { title: "Skills." },
    experience: { title: "Experience." },
    services_page: { title: "What is", titleAccent: "on offer.", intro: "" },
    work_page: { intro: "" },
    contact_page: {
      titleAccent: "Send a message.", intro: "Use the form to get in touch.",
      email: (store.contact_email ?? "").trim(), phone: "", location: "", photo: "", photoAlt: "", needLabel: "",
    },
    footer: { line: "" },
  };
}

/** List items shown in place of an untouched sample item. `null` drops the item. */
const LIVE_ITEMS: Record<string, Record<string, Array<Record<string, unknown> | null>>> = {
  clients: { items: [null, null, null, null] },
  band: { stats: [null, null, null] },
  reviews: { items: [null, null] },
  experience: { items: [null, null, null] },
  services: {
    items: [
      { title: "Service one", text: "Describe what you offer.", detail: "Describe what you offer and who it is for.", tags: "" },
      { title: "Service two", text: "Describe what you offer.", detail: "Describe what you offer and who it is for.", tags: "" },
      { title: "Service three", text: "Describe what you offer.", detail: "Describe what you offer and who it is for.", tags: "" },
    ],
  },
  skills: {
    items: [
      { title: "Skill one", text: "Describe this skill." },
      { title: "Skill two", text: "Describe this skill." },
      { title: "Skill three", text: "Describe this skill." },
    ],
  },
  process: {
    items: [
      { title: "Talk", text: "Say what you need." },
      { title: "Plan", text: "Agree what happens next." },
      { title: "Deliver", text: "Finish and hand over the work." },
    ],
  },
  faq: {
    items: [{ question: "How do I start?", answer: "Send a message with the form on the Contact page." }, null, null],
  },
};

/**
 * Lists whose sample items are dropped on a live site match on the words only, so changing a switch or
 * a small field on a sample client, review or figure never puts the fake one on the live site.
 */
const MATCH_KEYS: Record<string, string[]> = {
  "clients.items": ["name"],
  "band.stats": ["value", "label"],
  "reviews.items": ["quote"],
  "experience.items": ["years", "title"],
};

const sameItem = (item: Record<string, unknown>, sample: Record<string, unknown>, keys?: string[]) =>
  (keys ?? Object.keys(sample)).every((k) => (item[k] ?? "") === (sample[k] ?? ""));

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

  for (const [id, fields] of Object.entries(liveWords(store))) {
    for (const [key, live] of Object.entries(fields)) {
      if (content[id] && content[id][key] === demo[id][key]) content[id][key] = live;
    }
  }
  for (const [id, lists] of Object.entries(LIVE_ITEMS)) {
    for (const [key, replacements] of Object.entries(lists)) {
      const samples: Section[] = demo[id]?.[key] ?? [];
      content[id][key] = (content[id][key] ?? []).flatMap((item: Section) => {
        const index = samples.findIndex((sample) => sameItem(item, sample, MATCH_KEYS[`${id}.${key}`]));
        if (index < 0) return [item];
        const replacement = replacements[index];
        return replacement ? [replacement] : [];
      });
    }
  }
  return content;
}
