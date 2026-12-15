/**
 * Section values for the renderers. Founder rule, 15 Dec 2026: every store and website comes with
 * sample data, so a new owner edits real-looking sections instead of filling empty ones. The demo,
 * the editor preview and a fresh live site therefore show the same sample words, items and photos.
 * One thing stays real: the contact email shows the store's own address once it has one, so the
 * sample designer's address is never offered to visitors.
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
  if (!isPreview && email && content.contact_page && content.contact_page.email === demo.contact_page.email) {
    content.contact_page.email = email;
  }
  return content;
}
