import type { MenuPageInput } from "@/lib/themes/websiteMenu";

export type FoldMenuKey = "home" | "menu" | "about" | "visit" | "contact" | "blog";

export const ENTRY_PAGES: FoldMenuKey[] = ["home", "menu", "contact"];

export function pageAvailable(
  key: FoldMenuKey,
  { isEntry, isPreview, published, blog = false }: { isEntry: boolean; isPreview: boolean; published: ReadonlySet<string>; blog?: boolean }
): boolean {
  if (isEntry && !ENTRY_PAGES.includes(key)) return false;
  if (key === "blog" && !blog) return false;
  return key === "home" || isPreview || published.has(key);
}

export function ownerHeaderLinks(
  headerPages: ReadonlyArray<{ title?: string; slug?: string; href?: string }> | undefined,
  themeSlugs: readonly string[]
): Array<{ key: string; label: string; path: string }> {
  const seen = new Set<string>(themeSlugs);
  const out: Array<{ key: string; label: string; path: string }> = [];
  for (const p of headerPages ?? []) {
    const slug = String(p?.slug || "").replace(/^\/+/, "");
    const label = String(p?.title || "").trim();
    if (!slug || !label || seen.has(slug) || !/^[a-z0-9-]+$/.test(slug)) continue;
    seen.add(slug);
    out.push({ key: `owner:${slug}`, label, path: `/${slug}` });
  }
  return out;
}

export type { MenuPageInput };
