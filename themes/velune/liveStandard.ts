import { findStorePageFor } from "@/lib/themes/samplePageLinks";

export interface FooterLink {
  label: string;
  href: string;
}

const COMMERCE_PREFIXES = [
  "/collections",
  "/product",
  "/products",
  "/cart",
  "/wishlist",
  "/orders",
  "/checkout",
];

function isBuiltinRoute(pathname: string, isSiteMode: boolean): boolean {
  if (pathname === "/") return true;
  if (isSiteMode) return false;
  return COMMERCE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/** Resolves a footer link for live stores; returns null if it points to a missing store page or commerce route in site mode. */
export function resolveLiveFooterHref(
  link: FooterLink,
  isPreview: boolean,
  storePages: { title: string; slug: string }[],
  isSiteMode = false
): string | null {
  const raw = (link.href || "").trim();
  if (!raw) return null;
  if (isPreview) return raw;
  if (/^(https?:\/\/|mailto:|tel:)/i.test(raw)) return raw;
  if (raw === "/#footer" || raw === "#footer") return null;

  const [pathPart] = raw.split("#");
  const normalizedPath = pathPart.startsWith("/") ? pathPart : `/${pathPart}`;
  if (isBuiltinRoute(normalizedPath, isSiteMode)) return raw;

  const slug = normalizedPath.replace(/^\/+/, "");
  const exact = storePages.find((p) => p.slug === slug);
  if (exact) return `/${exact.slug}`;

  const matched = findStorePageFor(link.label, storePages);
  return matched ? `/${matched.slug.replace(/^\/+/, "")}` : null;
}

export interface FooterColumn {
  heading: string;
  links: FooterLink[];
}

/** Appends a "Links" column for any footerPages not already linked by an existing column. */
export function appendUnlinkedFooterPages(
  columns: FooterColumn[],
  footerPages: { title: string; slug: string }[]
): FooterColumn[] {
  const normalize = (href: string) => {
    const clean = href.trim().split("#")[0].replace(/\/+$/, "");
    return clean.startsWith("/") ? clean : `/${clean}`;
  };
  const linked = new Set(columns.flatMap((c) => c.links.map((l) => normalize(l.href))));
  const extra: FooterLink[] = [];
  for (const page of footerPages) {
    if (!page?.slug) continue;
    const href = `/${page.slug.replace(/^\/+/, "")}`;
    if (linked.has(normalize(href))) continue;
    linked.add(normalize(href));
    extra.push({ label: page.title || page.slug, href });
  }
  if (extra.length === 0) return columns;
  return [...columns, { heading: "Links", links: extra }];
}

/** Filters Velune sections on live stores so placeholder/empty sections never render without owner content. */
export function resolveVeluneRenderSection(
  section: Record<string, any>,
  opts: { isPreview: boolean; isSiteMode: boolean }
): Record<string, any> | null {
  if (!section || section.enabled === false) return null;
  const { isPreview, isSiteMode } = opts;

  if (!isPreview && !isSiteMode) {
    if (section.type === "social_grid" || section.type === "social_gallery") {
      const hasImages = [1, 2, 3, 4, 5, 6].some((i) => Boolean(String(section[`image${i}`] || "").trim()));
      if (!hasImages) return null;
    }
    if (section.type === "collection_promo" || section.type === "promo_tiles") {
      const tiles = Array.isArray(section.tiles) ? section.tiles : [];
      const hasTileImages =
        tiles.some((t: any) => Boolean(String(t?.image || "").trim())) ||
        Boolean(String(section.tile1Image || "").trim()) ||
        Boolean(String(section.tile2Image || "").trim());
      if (!hasTileImages) return null;
    }
  }

  return section;
}
