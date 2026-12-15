/**
 * One admin list for everything the platform hosts:
 *   - Store:          a client shop on a store plan (can sell products)
 *   - Website:        a client site on a site plan (no products)
 *   - Custom hosted:  a hosted Vercel project with no linked store (Open only, no Edit)
 *
 * Plain logic so it can be unit tested.
 */
import { isSiteModeStore } from "@/lib/themes/siteMode";

export type SiteType = "store" | "website" | "custom";
export type SiteTypeFilter = "all" | SiteType;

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

/** Store or Website, from the store's plan (site plans allow no products). */
export function siteTypeForStore(store: {
  current_plan_name?: string | null;
  branding_kind?: string | null;
}): Exclude<SiteType, "custom"> {
  return isSiteModeStore({
    current_plan_name: store.current_plan_name ?? null,
    branding: store.branding_kind ? { kind: store.branding_kind } : null,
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

/** Keep only the store rows the type filter asks for. */
export function filterStoresByType<T extends { current_plan_name?: string | null; branding_kind?: string | null }>(
  rows: T[],
  filter: SiteTypeFilter
): (T & { type: Exclude<SiteType, "custom"> })[] {
  const typed = rows.map((r) => ({ ...r, type: siteTypeForStore(r) }));
  if (filter === "all") return typed;
  if (filter === "custom") return [];
  return typed.filter((r) => r.type === filter);
}
