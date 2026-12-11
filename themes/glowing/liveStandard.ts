/**
 * Live-store standard for this theme (founder rule, 11 Dec): on a real store there are no
 * fake delivery, returns, press, review or app claims and no dead links. The theme demo
 * (isPreview) keeps every sample. Owner-edited values always render: only values that still
 * equal the shipped sample are hidden. Pure functions, so they can be unit tested.
 */
import { findStorePageFor, type StorePageRef } from "@/lib/themes/samplePageLinks";

export interface LiveSample {
  announcementTexts: string[];
  featureItems: { title: string; subtitle?: string }[];
  socialImages: string[];
  bannerSubheadings: string[];
  /** The shipped product-page trust items (the theme default when the owner saved none). */
  trustRowItems?: { label: string }[];
}

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const same = (a: unknown, b: unknown) => norm(a) === norm(b);

function isSampleFeature(item: any, sample: LiveSample): boolean {
  return sample.featureItems.some((s) => same(s.title, item?.title) && same(s.subtitle ?? "", item?.subtitle ?? ""));
}

/** Sections a live store should draw. The demo and the editor preview get them unchanged. */
export function applyLiveSections(sections: any[], sample: LiveSample, isPreview: boolean): any[] {
  if (isPreview || !Array.isArray(sections)) return sections;
  return sections.map((s) => {
    if (!s || s.enabled === false) return s;
    switch (s.type) {
      case "announcement_bar": {
        const text = norm(s.text);
        // Empty or still the sample claim: no bar. A link-only bar is not a claim and stays.
        return !text || sample.announcementTexts.some((t) => same(t, text)) ? { ...s, enabled: false } : s;
      }
      case "service_features": {
        const items = (Array.isArray(s.items) ? s.items : []).filter((i: any) => !isSampleFeature(i, sample));
        return items.length === 0 ? { ...s, enabled: false, items } : { ...s, items };
      }
      // Sample social/photo grids and the newsletter are handled by the shared fix
      // (fix/live-standard-shared), so this theme leaves them alone.
      case "logo_cloud": {
        const logos = Array.isArray(s.logos) ? s.logos.filter((l: any) => l?.name || l?.image) : [];
        return logos.length === 0 ? { ...s, enabled: false, logos } : { ...s, logos };
      }
      case "promotional_banner":
        return sample.bannerSubheadings.some((t) => same(t, s.description)) ? { ...s, description: "" } : s;
      default:
        return s;
    }
  });
}

/**
 * Bag and product-page promises on a live store:
 * - Free-delivery bar: only from a real threshold. With the default source ("shipping_rates")
 *   it needs the store's own free-over shipping rate; the theme's sample amount is never used
 *   as a fallback. An owner who picked source "theme" keeps the threshold they typed.
 * - Trust row: the shipped sample items ("Free delivery…", "Easy returns") are dropped; the
 *   owner's own items stay. No items left: no row.
 */
export function applyLiveSettings(
  settings: Record<string, unknown> | undefined,
  isPreview: boolean,
  sample?: Pick<LiveSample, "trustRowItems">
): Record<string, unknown> | undefined {
  if (isPreview) return settings;
  const cart = (settings?.cartDrawer ?? settings?.cart ?? {}) as Record<string, unknown>;
  const pdp = (settings?.productPage ?? {}) as Record<string, unknown>;
  const sampleTrust = sample?.trustRowItems ?? [];
  const trust = (Array.isArray(pdp.trustRowItems) ? pdp.trustRowItems : sampleTrust) as { label?: string }[];
  const ownTrust = trust.filter((i) => norm(i?.label) && !sampleTrust.some((s) => same(s.label, i?.label)));
  return {
    ...(settings ?? {}),
    cartDrawer: cart.freeDeliverySource === "theme" ? cart : { ...cart, freeDeliveryThreshold: 0 },
    productPage: { ...pdp, trustRowItems: ownTrust, ...(ownTrust.length === 0 ? { trustRowEnabled: false } : {}) },
  };
}

export interface FooterLink {
  label: string;
  href: string;
}

const ALWAYS_REAL = /^(https?:|mailto:|tel:)/i;
const SHOP_ROUTES = /^\/(collections|products|cart|search)(\/|$|\?)/i;

/**
 * A footer link survives on a live store when it opens something that exists: a web link,
 * a shop route, or a store page. A sample link whose label matches a store page ("Contact")
 * is pointed at that page; one that matches nothing is dropped.
 */
const words = (v: string) => ` ${v.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** "Contact" also finds a page called "Contact us"; "Privacy" finds "Privacy Policy". */
function looseStorePage(label: string, pages: StorePageRef[]): StorePageRef | null {
  const l = words(label);
  if (l.trim().length < 4) return null;
  return pages.find((p) => p?.slug && (words(p.title ?? "").includes(l) || words(p.slug).includes(l))) ?? null;
}

export function liveFooterLink(link: FooterLink, pages: StorePageRef[]): FooterLink | null {
  const href = (link.href || "").trim();
  if (ALWAYS_REAL.test(href) || href === "/" || SHOP_ROUTES.test(href)) return link;
  const slug = href.replace(/^\/+/, "").split(/[?#]/)[0];
  if (slug && pages.some((p) => p.slug === slug)) return link;
  const page = findStorePageFor(link.label, pages) ?? looseStorePage(link.label, pages);
  return page ? { label: link.label, href: `/${page.slug}` } : null;
}

export function liveFooterColumns<T extends { links: FooterLink[] }>(columns: T[], pages: StorePageRef[], isPreview: boolean): T[] {
  if (isPreview) return columns;
  return columns
    .map((c) => ({ ...c, links: c.links.map((l) => liveFooterLink(l, pages)).filter((l): l is FooterLink => !!l) }) as T)
    .filter((c) => c.links.length > 0);
}

/** Sample footer text the live store should not show (e.g. a sample tagline). */
export function liveText(value: unknown, sampleValues: string[], isPreview: boolean): string {
  const v = String(value ?? "");
  if (isPreview) return v;
  return sampleValues.some((s) => same(s, v)) ? "" : v;
}
