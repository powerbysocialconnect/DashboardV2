import type { MenuKey } from "@/lib/themes/websiteMenu";

export type { MenuKey };

export const ENTRY_PAGES: MenuKey[] = ["home", "work", "contact"];

export function pageAvailable(
  key: MenuKey,
  {
    isEntry,
    isPreview,
    published,
    blog = false,
  }: { isEntry: boolean; isPreview: boolean; published: ReadonlySet<string>; blog?: boolean }
): boolean {
  if (isEntry && !ENTRY_PAGES.includes(key)) return false;
  if (key === "blog" && !blog) return false;
  return key === "home" || isPreview || published.has(key);
}
