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
 * Only brand name, copyright, map pin label and contact email fall back to the website's own details.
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

  if (isPreview) return content;

  const siteName = (store.name ?? "").trim();
  const email = (store.contact_email ?? "").trim();

  if (siteName) {
    if (content.header?.brandName === demo.header.brandName) content.header.brandName = siteName;
    if (content.hero?.wordmark === demo.hero.wordmark) content.hero.wordmark = siteName;
    if (content.footer?.brandName === demo.footer.brandName) content.footer.brandName = siteName;
    if (content.footer?.copyrightText === demo.footer.copyrightText) {
      content.footer.copyrightText = `© ${new Date().getFullYear()} ${siteName}`;
    }
    if (content.visit_map?.pinLabel === demo.visit_map.pinLabel) content.visit_map.pinLabel = siteName;
  }
  if (email && content.visit_booking && content.visit_booking.cardEmail === demo.visit_booking.cardEmail) {
    content.visit_booking.cardEmail = email;
  }

  return content;
}
