import type { NavPage } from "@/lib/menus/navPageHelpers";

const isWorkLink = (page: NavPage): boolean =>
  page.slug === "work" ||
  (page.href ?? "").split(/[?#]/)[0].replace(/\/+$/, "") === "/work" ||
  (page.children ?? []).some(isWorkLink);

/**
 * Website stores with visible projects always get a way to reach /work. The link is added only
 * when the owner's menu has no Work link of its own (a "work" page or a custom /work link).
 */
export function withWorkLink(headerPages: NavPage[], hasVisibleProjects: boolean, label: string): NavPage[] {
  if (!hasVisibleProjects || headerPages.some(isWorkLink)) return headerPages;
  return [...headerPages, { title: label, slug: "work", href: "/work", auto: true }];
}
