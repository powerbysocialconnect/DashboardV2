/**
 * Drops dead links from the header menu. A parent whose own link is dead stays
 * while it still has a live child: the header draws it as a button that only
 * opens the drop-down, so the dead link is never followed.
 */
export function liveMenu<T extends { href?: string; children?: T[] }>(pages: T[], live: (href: T["href"]) => unknown): T[] {
  return pages
    .map((page) => (page.children ? { ...page, children: page.children.filter((child) => live(child.href)) } : page))
    .filter((page) => (page.children?.length ?? 0) > 0 || Boolean(live(page.href)));
}
