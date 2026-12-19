/**
 * Order of the Home page parts the owner can move in the editor. The default is the order the
 * Home page always had, so a store with no saved order looks exactly as before.
 * Parts that are hidden or gated (plan, live rules, empty lists) are decided by HomePage, not here.
 */
export const HOME_PART_IDS = [
  "hero",
  "trust",
  "services",
  "featured",
  "recent_projects",
  "process",
  "reviews",
  "faq",
  "areas",
  "latest_posts",
  "cta",
] as const;

export type HomePartId = (typeof HOME_PART_IDS)[number];

export const DEFAULT_HOME_ORDER: readonly HomePartId[] = HOME_PART_IDS;

/**
 * Turns the requested order (section ids, as the storefront passes them) into the Home parts in
 * order. Unknown and repeated ids are dropped; parts the request leaves out go after the rest in
 * their default position.
 */
export function homePartOrder(requested?: readonly unknown[] | null): HomePartId[] {
  const known = new Set<string>(HOME_PART_IDS);
  const seen = new Set<HomePartId>();
  const out: HomePartId[] = [];

  for (const raw of requested ?? []) {
    if (typeof raw !== "string" || !known.has(raw)) continue;
    const id = raw as HomePartId;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }

  for (const id of DEFAULT_HOME_ORDER) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}
