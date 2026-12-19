export type HomePartId =
  | "hero"
  | "trust"
  | "services"
  | "why_us"
  | "projects"
  | "process"
  | "faq"
  | "latest_posts"
  | "reviews_quote";

export const HOME_DEFAULT_ORDER: readonly HomePartId[] = [
  "hero",
  "trust",
  "services",
  "why_us",
  "projects",
  "process",
  "faq",
  "latest_posts",
  "reviews_quote",
];

const HOME_PART_SET = new Set<string>(HOME_DEFAULT_ORDER);

export function homePartOrder(storedOrder?: readonly unknown[]): HomePartId[] {
  const out: HomePartId[] = [];
  for (const id of storedOrder ?? []) {
    if (typeof id === "string" && HOME_PART_SET.has(id) && !out.includes(id as HomePartId)) {
      out.push(id as HomePartId);
    }
  }
  for (const id of HOME_DEFAULT_ORDER) {
    if (!out.includes(id)) out.push(id);
  }
  return out;
}
