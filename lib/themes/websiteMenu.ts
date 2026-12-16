export type MenuKey = "home" | "about" | "services" | "work" | "contact" | "blog";

/** Entry Website: 3 pages (Home, Work, Contact). Bigger plans show all five menu pages. */
export const ENTRY_PAGES: MenuKey[] = ["home", "work", "contact"];

/**
 * Whether a menu page may be shown or linked: the plan allows it and the site has it published.
 * The editor preview has no real pages, so it shows them all.
 * Blog is the exception: only a plan with the blog has it, in the preview too.
 */
export function pageAvailable(
  key: MenuKey,
  { isEntry, isPreview, published, blog = false }: { isEntry: boolean; isPreview: boolean; published: ReadonlySet<string>; blog?: boolean }
): boolean {
  if (isEntry && !ENTRY_PAGES.includes(key)) return false;
  if (key === "blog" && !blog) return false;
  return key === "home" || isPreview || published.has(key);
}

/**
 * The Home About button. When the About page is not available it falls back to Contact and uses the
 * contact wording, so a "Read more" button never opens the contact form. Hidden when neither page exists.
 */
export function aboutButton(opts: {
  aboutHref: string;
  contactHref: string;
  label: string;
  contactLabel: string;
}): { href: string; label: string } | null {
  if (opts.aboutHref) return { href: opts.aboutHref, label: opts.label };
  if (opts.contactHref) return { href: opts.contactHref, label: opts.contactLabel };
  return null;
}

/**
 * Pages the owner added (Website > Pages, or "Add page" in the theme editor) and put in the
 * header menu. They follow the theme's own links. A page whose address is one of the theme's
 * pages, or that has no address, is skipped so nothing shows twice.
 */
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

const THEME_PATHS: Record<string, MenuKey> = {
  "": "home",
  "/": "home",
  "/about": "about",
  "/services": "services",
  "/work": "work",
  "/contact": "contact",
  "/blog": "blog",
};

export interface FollowedLink {
  /** A theme page key, or "owner:<slug>" / "menu:<n>" for any other link. */
  key: string;
  label: string;
  /** The saved link: a path on this website or a full address. */
  href: string;
  /** Set for one of the theme's own pages, so the caller can check the plan and the published pages. */
  themeKey?: MenuKey;
  openInNewTab: boolean;
  /** Links the owner put under this one in Dashboard > Menus (one level, shown as a dropdown). */
  children: FollowedLink[];
}

export type MenuPageInput = {
  title?: string;
  slug?: string;
  href?: string;
  openInNewTab?: boolean;
  auto?: boolean;
  children?: MenuPageInput[];
};

/**
 * The header links as the owner set them in Dashboard > Menus, in that order.
 * Returns null when the owner has no links of their own there (an empty menu, or only the Work link the
 * platform adds when there are visible projects): the header then falls back to the theme's own links.
 * Pages that are hidden or still drafts never arrive here, because the saved menu is resolved without them.
 *
 * Names: the link's own name from Menus wins, except for a theme page whose "Menu: ..." name in the editor
 * was changed from the theme default; that editor name wins then, so both places keep working.
 */
export function followMenuLinks(
  headerPages: ReadonlyArray<MenuPageInput> | undefined,
  editorLabels: Partial<Record<MenuKey, string>>,
  themeDefaults: Partial<Record<MenuKey, string>>
): FollowedLink[] | null {
  const usable = (list: ReadonlyArray<MenuPageInput> | undefined) =>
    (list ?? []).filter((p) => String(p?.href ?? "").trim() && String(p?.title ?? "").trim());
  const pages = usable(headerPages);
  if (!pages.some((p) => !p.auto)) return null;
  const seen = new Set<string>();
  const toLink = (p: MenuPageInput, id: string, withChildren: boolean): FollowedLink | null => {
    const raw = String(p.href).trim();
    const external = /^(https?:|mailto:|tel:)/i.test(raw);
    const path = external ? raw : "/" + raw.split(/[?#]/)[0].replace(/^\/+/, "").replace(/\/+$/, "");
    const themeKey = external ? undefined : THEME_PATHS[path === "/" ? "/" : path];
    const dedupe = themeKey ?? raw;
    if (seen.has(dedupe)) return null;
    seen.add(dedupe);
    const editorLabel = themeKey ? String(editorLabels[themeKey] ?? "").trim() : "";
    const changed = Boolean(themeKey && editorLabel && editorLabel !== themeDefaults[themeKey]);
    const children: FollowedLink[] = [];
    if (withChildren) {
      usable(p.children).forEach((c, j) => {
        const child = toLink(c, `${id}.${j}`, false);
        if (child) children.push(child);
      });
    }
    return {
      key: themeKey ?? (external ? `menu:${id}` : `owner:${path.slice(1)}`),
      label: changed ? editorLabel : String(p.title).trim(),
      href: themeKey ? "" : raw,
      themeKey,
      openInNewTab: Boolean(p.openInNewTab),
      children,
    };
  };
  const out: FollowedLink[] = [];
  pages.forEach((p, i) => {
    const link = toLink(p, String(i), true);
    if (link) out.push(link);
  });
  return out;
}
