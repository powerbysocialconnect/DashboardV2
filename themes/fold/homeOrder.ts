export const HOME_PART_IDS = [
  "hero",
  "story",
  "menu_preview",
  "pillars",
  "gallery",
  "reviews",
  "latest_posts",
  "banner",
] as const;

export type HomePartId = (typeof HOME_PART_IDS)[number];

export const DEFAULT_HOME_ORDER: readonly HomePartId[] = HOME_PART_IDS;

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
