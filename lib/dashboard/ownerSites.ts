/**
 * Owners with more than one site: which one the dashboard works on.
 *
 * The choice lives in an httpOnly cookie (same options as the admin "Edit this
 * store" cookie, but its own name, so an admin's client session and their own
 * choice never overwrite each other). The cookie grants nothing: the server
 * looks the id up among the signed-in user's own sites on every call.
 *
 * This file is plain logic (no Next or Supabase imports) so it can be unit tested.
 */

import { isStoreId, parseAdminEditCookie } from "@/lib/admin/editStore";
import { isStallStore } from "@/lib/stalls/plans";
import { isSiteModeStore } from "@/lib/themes/siteMode";

export const ACTIVE_SITE_COOKIE = "pc_active_site";

/** Remembered until the owner picks another site or clears their cookies. */
export const ACTIVE_SITE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

/** Key in the user's server-only app_metadata: the last site chosen, for a new browser. */
export const LAST_SITE_METADATA_KEY = "pc_last_site_id";

export type OwnerSiteRow = {
  id: string;
  owner_id?: string | null;
  name: string | null;
  subdomain: string | null;
  branding?: Record<string, unknown> | null;
  current_plan_name?: string | null;
  public_status?: string | null;
  created_at?: string | null;
};

/** Server-computed role for the active site. Fail-safe: anything not owned by userId is "co_owner". */
export function resolveActiveSiteRole(
  site: Pick<OwnerSiteRow, "owner_id"> | null | undefined,
  userId: string
): "owner" | "co_owner" {
  return site?.owner_id && site.owner_id === userId ? "owner" : "co_owner";
}

const UNNAMED = { Website: "My website", Store: "My store", Stall: "My stall" } as const;

export type DashboardSite = {
  id: string;
  name: string;
  type: "Website" | "Store" | "Stall";
  /** In the trash: still reachable, so the owner can restore it. */
  closed: boolean;
};

const isClosed = (site: OwnerSiteRow) => site.public_status === "trashed";

/**
 * The site to open, from the user's own sites only: the cookie's choice, else
 * the last site they chose anywhere, else the newest one that is not in the
 * trash, else the newest.
 */
export function pickOwnerSite<S extends OwnerSiteRow>(input: {
  sites: S[];
  cookieValue?: string | null;
  lastUsedId?: unknown;
}): S | null {
  const owned = (id: string | null) => (id ? input.sites.find((s) => s.id.toLowerCase() === id) : undefined);
  const chosen = owned(parseAdminEditCookie(input.cookieValue));
  if (chosen) return chosen;
  const lastUsed = owned(isStoreId(input.lastUsedId) ? input.lastUsedId.toLowerCase() : null);
  if (lastUsed && !isClosed(lastUsed)) return lastUsed;
  const newestFirst = [...input.sites].sort((a, b) =>
    String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""))
  );
  return newestFirst.find((s) => !isClosed(s)) ?? newestFirst[0] ?? null;
}

/** What the switcher shows: open sites first, each by name. */
export function listDashboardSites(sites: OwnerSiteRow[]): DashboardSite[] {
  return sites
    .map((s) => {
      const type: DashboardSite["type"] = isStallStore(s) ? "Stall" : isSiteModeStore(s) ? "Website" : "Store";
      return {
        id: s.id,
        name: s.name?.trim() || s.subdomain || UNNAMED[type],
        type,
        closed: isClosed(s),
      };
    })
    .sort((a, b) => Number(a.closed) - Number(b.closed) || a.name.localeCompare(b.name));
}

export type SwitchSiteDecision =
  | { ok: true; storeId: string }
  | { ok: false; status: 400 | 401 | 403 | 409; error: string };

/** Who may switch to a site: only its owner. A missing site gets the same answer as someone else's. */
export function decideSwitchSite(input: {
  userId: string | null;
  storeId: unknown;
  ownSites: { id: string }[];
  adminEditing: boolean;
}): SwitchSiteDecision {
  if (!input.userId) return { ok: false, status: 401, error: "Please sign in again." };
  if (!isStoreId(input.storeId)) return { ok: false, status: 400, error: "That site id is not valid." };
  if (input.adminEditing) {
    return { ok: false, status: 409, error: "You are editing a client's site. Stop editing it first, then switch." };
  }
  const wanted = input.storeId.toLowerCase();
  const site = input.ownSites.find((s) => s.id.toLowerCase() === wanted);
  if (!site) return { ok: false, status: 403, error: "You can only open your own sites." };
  return { ok: true, storeId: site.id };
}
