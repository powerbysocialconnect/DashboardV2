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
    if (storeName && content.header && content.header.brandName === demo.header.brandName) {
      content.header.brandName = storeName;
    }
    if (content.header && content.header.emergencyPhone === demo.header.emergencyPhone) {
      content.header.emergencyPhone = "";
    }
    if (content.footer) {
      if (storeName && content.footer.copyright === demo.footer.copyright) {
        content.footer.copyright = `© ${new Date().getFullYear()} ${storeName}`;
      }
      if (content.footer.phone === demo.footer.phone) content.footer.phone = "";
      if (content.footer.email === demo.footer.email) content.footer.email = email;
      if (content.footer.area === demo.footer.area) content.footer.area = "";
      if (content.footer.hours === demo.footer.hours) content.footer.hours = "";
    }
    if (content.contact_page) {
      if (email && content.contact_page.email === demo.contact_page.email) {
        content.contact_page.email = email;
      }
      if (content.contact_page.phone === demo.contact_page.phone) content.contact_page.phone = "";
      if (content.contact_page.location === demo.contact_page.location) content.contact_page.location = "";
    }
    if (storeName && content.about_page && content.about_page.title === demo.about_page.title) {
      content.about_page.title = storeName;
    }
  }
  return content;
}
