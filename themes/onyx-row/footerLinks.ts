/** Which of the owner's footer links a store shows. Pure, so it can be tested on its own. */
import { planHasBlog } from "../../lib/blog/plan";
import { isUnpublishedPageLink } from "../../lib/themes/pageLinks";

export type FooterLink = { column?: string; label?: string; url?: string };

/** The two sample shop rows exactly as the theme ships them (definition.ts). */
const SAMPLE_SHOP_LINKS = [
  { column: "Shop", label: "Bundles", url: "/collections/all" },
  { column: "Shop", label: "Lace wigs", url: "/collections/all" },
];

const text = (value: unknown) => (typeof value === "string" ? value : "");
const isSame = (a: FooterLink, b: FooterLink) => a.column === b.column && a.label === b.label && a.url === b.url;

function isGone(url: string, site: FooterSite): boolean {
  const path = url.trim().split(/[?#]/)[0];
  const category = /^\/collections\/([^/]+)\/?$/i.exec(path)?.[1]?.toLowerCase();
  if (category) {
    return category !== "all" && Array.isArray(site.categories) && !site.categories.some((c) => text(c?.slug).toLowerCase() === category);
  }
  if (/^\/blog(\/|$)/i.test(path)) return Boolean(site.planName) && !planHasBlog(site.planName);
  // Store addresses that are not owner pages.
  if (/^\/(search|shop)\/?$/i.test(path)) return false;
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
  // Both sample rows still as shipped means the owner has not made the shop column theirs.
  // A "Bundles" link the owner wrote themselves keeps its name.
  const untouched = SAMPLE_SHOP_LINKS.every((sample) => filled.some((l) => isSame(l, sample)));
  return filled
    .filter((l) => !isGone(text(l.url), site))
    .map((l) => (untouched && SAMPLE_SHOP_LINKS.some((sample) => isSame(l, sample)) ? { ...l, label: "Shop all" } : l))
    .filter((l, i, all) => all.findIndex((o) => isSame(o, l)) === i);
}
