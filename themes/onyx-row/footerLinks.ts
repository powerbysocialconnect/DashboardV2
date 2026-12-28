/** Which of the owner's footer links a store shows. Pure, so it can be tested on its own. */
import { planHasBlog } from "../../lib/blog/plan";
import { isUnpublishedPageLink } from "../../lib/themes/pageLinks";

export type FooterLink = { column?: string; label?: string; url?: string };

const text = (value: unknown) => (typeof value === "string" ? value : "");
const isSame = (a: FooterLink, b: FooterLink) => a.column === b.column && a.label === b.label && a.url === b.url;

function isGone(url: string, site: FooterSite): boolean {
  const path = url.trim().split(/[?#]/)[0];
  const category = /^\/collections\/([^/]+)\/?$/i.exec(path)?.[1]?.toLowerCase();
  if (category) {
    return category !== "all" && Array.isArray(site.categories) && !site.categories.some((c) => text(c?.slug).toLowerCase() === category);
  }
  if (/^\/blog(\/|$)/i.test(path)) return Boolean(site.planName) && !planHasBlog(site.planName);
  // "/shop" and "/search" are not store routes here, so they stay only as published owner pages.
  return isUnpublishedPageLink(url, site.publishedPageSlugs);
}

export type FooterSite = {
  isPreview: boolean;
  publishedPageSlugs?: unknown;
  categories?: { slug?: string | null }[];
  planName?: string | null;
};

export function shownFooterLinks(links: FooterLink[], site: FooterSite): FooterLink[] {
  const filled = links.filter((l) => text(l.label) && text(l.url));
  if (site.isPreview) return filled;
  return filled
    .filter((l) => !isGone(text(l.url), site))
    .filter((l, i, all) => all.findIndex((o) => isSame(o, l)) === i);
}
