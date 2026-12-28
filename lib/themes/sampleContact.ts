/**
 * Made-up contact details (an email, a phone number, an address) that ship with a theme's demo.
 * The demo and the editor show them. A live site never does: somebody would write to, ring or
 * visit an address that is not the owner's. They come back as soon as the owner types their own.
 */
import type { ThemeDefinition, ThemeFieldDefinition } from "./types";

/** Addresses under .example can never receive mail, so they are always samples. */
const SAMPLE_EMAIL = /^[^\s@]+@(?:[a-z0-9-]+\.)*example$/i;

/** 01632 is not a real area code, so its numbers are always samples. */
const SAMPLE_PHONE = /^01632\d{5,6}$/;

/**
 * The other numbers Ofcom keeps free for made-up use. An owner may have typed one of these, so they
 * count as a sample only while the field still holds the theme's own value.
 */
const SPARE_PHONE = /^0(?:(?:113|114|115|116|117|118|121|131|141|151|161|191)4960|2079460|7700900|8081570|9098790|3069990)\d{3}$/;

const words = (value: unknown): string => String(value ?? "").replace(/\s+/g, " ").trim();

const phoneDigits = (text: string): string =>
  text.replace(/^tel:/i, "").replace(/[\s().-]/g, "").replace(/^(?:\+|00)440?/, "0");

/** The value is nothing but an email or phone number that nobody can own, whoever saved it. */
export function isSampleContactValue(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const text = words(value);
  if (!text) return false;
  return SAMPLE_EMAIL.test(text.replace(/^mailto:/i, "")) || SAMPLE_PHONE.test(phoneDigits(text));
}

const fieldsOf = (theme: ThemeDefinition | null | undefined, section: Record<string, any>): ThemeFieldDefinition[] => {
  const all = theme?.editableSections ?? [];
  const id = String(section.id ?? section.type ?? "");
  return (all.find((s) => s.id === id) ?? all.find((s) => s.type === section.type))?.fields ?? [];
};

/** The fields of a section that still hold a made-up contact detail. */
export function sampleContactKeys(theme: ThemeDefinition | null | undefined, section: Record<string, any>): string[] {
  const flagged = new Map(
    fieldsOf(theme, section)
      .filter((f) => f.sampleContact || SPARE_PHONE.test(phoneDigits(words(f.defaultValue))))
      .map((f) => [f.key, words(f.defaultValue)])
  );
  return Object.keys(section).filter((key) => {
    const value = section[key];
    if (typeof value !== "string" || !value.trim()) return false;
    return isSampleContactValue(value) || (flagged.has(key) && flagged.get(key) === words(value));
  });
}

/**
 * The section without its made-up contact details. The keys go, rather than turning empty, so a
 * website can still put the owner's own contact email there; an emptied field stays empty.
 */
export function withoutSampleContacts(
  theme: ThemeDefinition | null | undefined,
  section: Record<string, any>
): Record<string, any> {
  const keys = sampleContactKeys(theme, section);
  if (keys.length === 0) return section;
  const next = { ...section };
  for (const key of keys) delete next[key];
  return next;
}

/** Last step of a website's live content: whatever made-up contact detail is left shows as nothing. */
export function blankSampleContacts(theme: ThemeDefinition, content: Record<string, Record<string, any>>): void {
  for (const [id, section] of Object.entries(content)) {
    const keys = sampleContactKeys(theme, section);
    if (keys.length > 0) content[id] = { ...section, ...Object.fromEntries(keys.map((key) => [key, ""])) };
  }
}
