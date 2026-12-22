/**
 * One admin list for everything the platform hosts:
 *   - Store:          a client shop on a store plan (can sell products)
 *   - Website:        a client site on a site plan (no products)
 *   - Custom hosted:  a hosted Vercel project with no linked store (Open only, no Edit)
 *
 * Stalls are managed separately in Admin > Stalls & Reports and excluded here.
 *
 * Plain logic so it can be unit tested.
 */
import { isStallStore } from "@/lib/stalls/plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";

export type SiteType = "store" | "website" | "custom";
export type SiteTypeFilter = "all" | SiteType;

export type SiteStoreInput = {
  lane?: string | null;
  current_plan_name?: string | null;
  branding_kind?: string | null;
  branding?: Record<string, unknown> | null;
};

export const SITE_TYPE_LABELS: Record<SiteType, string> = {
  store: "Store",
  website: "Website",
  custom: "Custom hosted",
};

export const SITE_TYPE_FILTERS: { value: SiteTypeFilter; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "store", label: "Stores" },
  { value: "website", label: "Websites" },
  { value: "custom", label: "Custom hosted" },
];

export function parseSiteTypeFilter(value: string | null | undefined): SiteTypeFilter {
  return value === "store" || value === "website" || value === "custom" ? value : "all";
}

/** True when a row from the admin light query (or full store row) is a stall. */
export function isStallListRow(store: SiteStoreInput): boolean {
  const branding =
    store.branding ?? (store.branding_kind ? { kind: store.branding_kind } : null);
  return isStallStore({
    lane: store.lane ?? null,
    current_plan_name: store.current_plan_name ?? null,
    branding,
  });
}

/** Store or Website, from the store's plan (site plans allow no products). */
export function siteTypeForStore(store: SiteStoreInput): Exclude<SiteType, "custom"> {
  return isSiteModeStore({
    current_plan_name: store.current_plan_name ?? null,
    branding: store.branding ?? (store.branding_kind ? { kind: store.branding_kind } : null),
  })
    ? "website"
    : "store";
}

export type HostedSiteLike = {
  projectId: string;
  projectName: string;
  customDomains?: { name: string }[] | null;
  vercelSubdomain?: string | null;
  isPaused?: boolean | null;
  updatedAt?: number | string | null;
  linkedStore?: { id: string } | null;
};

export type CustomHostedRow = {
  type: "custom";
  projectId: string;
  name: string;
  url: string | null;
  host: string | null;
  isPaused: boolean;
  updatedAt: string | null;
};

/** Hosted projects with no linked store become "Custom hosted" rows. Linked ones already show as their store. */
export function customHostedRows(sites: HostedSiteLike[] | null | undefined): CustomHostedRow[] {
  return (sites ?? [])
    .filter((s) => s && !s.linkedStore)
    .map((s) => {
      const host = s.customDomains?.[0]?.name || s.vercelSubdomain || null;
      const updated = s.updatedAt == null ? null : new Date(s.updatedAt);
      return {
        type: "custom" as const,
        projectId: s.projectId,
        name: s.projectName,
        host,
        url: host ? `https://${host}` : null,
        isPaused: Boolean(s.isPaused),
        updatedAt: updated && !Number.isNaN(updated.getTime()) ? updated.toISOString() : null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Keep only the non-stall store/website rows the type filter asks for. */
export function filterStoresByType<T extends SiteStoreInput>(
  rows: T[],
  filter: SiteTypeFilter
): (T & { type: Exclude<SiteType, "custom"> })[] {
  const nonStalls = rows.filter((r) => !isStallListRow(r));
  const typed = nonStalls.map((r) => ({ ...r, type: siteTypeForStore(r) }));
  if (filter === "all") return typed;
  if (filter === "custom") return [];
  return typed.filter((r) => r.type === filter);
}

/**
 * Excludes stalls from counts and paging, and reports matchedOnlyStalls when a
 * search query matches only stall rows (with zero matching stores or websites).
 */
export function selectAdminSiteRows<T extends SiteStoreInput>(input: {
  rows: T[];
  type: SiteTypeFilter;
  query: string;
  page: number;
  pageSize: number;
}): {
  pageRows: (T & { type: Exclude<SiteType, "custom"> })[];
  total: number;
  matchedOnlyStalls: boolean;
} {
  const typed = filterStoresByType(input.rows, input.type);
  const total = typed.length;
  const pageRows = typed.slice(input.page * input.pageSize, (input.page + 1) * input.pageSize);
  const hasQuery = input.query.trim().length > 0;
  const onlyStalls = input.rows.length > 0 && input.rows.every(isStallListRow);
  return {
    pageRows,
    total,
    matchedOnlyStalls: hasQuery && total === 0 && onlyStalls,
  };
}
