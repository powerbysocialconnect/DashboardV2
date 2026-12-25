import { isBookPath } from "./live";

/** Which button name goes with which link field in the parts of an owner's page. */
const LINK_NAMES: Record<string, string[]> = {
  cta_button_url: ["cta_button_text"],
  ctaLink: ["ctaLabel"],
  ctaUrl: ["ctaLabel"],
  button_url: ["button_text"],
  buttonLink: ["buttonLabel", "ctaLabel"],
  linkUrl: ["linkLabel", "ctaLabel"],
  link: [],
};

function clean<T>(value: T): T {
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const cleaned = clean(item);
      if (cleaned !== item) changed = true;
      return cleaned;
    });
    return changed ? (next as unknown as T) : value;
  }
  if (!value || typeof value !== "object") return value;

  const source = value as Record<string, unknown>;
  const next: Record<string, unknown> = { ...source };
  let changed = false;
  for (const [key, field] of Object.entries(source)) {
    // Written text keeps its own link handling (see RichText).
    if (key === "content_doc") continue;
    if (Array.isArray(field)) {
      const cleaned = clean(field);
      if (cleaned !== field) {
        next[key] = cleaned;
        changed = true;
      }
    } else if (key in LINK_NAMES && typeof field === "string" && isBookPath(field)) {
      next[key] = "";
      for (const name of LINK_NAMES[key]) if (name in source) next[name] = "";
      changed = true;
    }
  }
  return changed ? (next as T) : value;
}

/**
 * Takes the /book buttons out of one page part, name included, so the button
 * hides instead of opening a page that is not there. Pictures and text stay.
 * Returns the same object when there is nothing to hide.
 */
export function withoutBookButtons<T>(section: T): T {
  return clean(section);
}

/** True on a live website whose bookings are off. Never for the editor, stores or stalls. */
export function shouldHideBookButtons(
  ctx: { isSiteMode?: boolean; isPreview?: boolean; settings?: Record<string, unknown> | null } | null | undefined
): boolean {
  return Boolean(ctx?.isSiteMode) && !ctx?.isPreview && ctx?.settings?.bookingsLive !== true;
}
