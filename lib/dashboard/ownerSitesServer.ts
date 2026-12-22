import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ACTIVE_SITE_COOKIE,
  ACTIVE_SITE_MAX_AGE_SECONDS,
  LAST_SITE_METADATA_KEY,
  pickOwnerSite,
  resolveActiveSiteRole,
  type OwnerSiteRow,
} from "./ownerSites";

export function activeSiteCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ACTIVE_SITE_MAX_AGE_SECONDS,
  };
}

/**
 * Every site this user owns, plus (unless includeCoOwned is false) the stalls they actively
 * co-own, newest first. Throws on lookup failure.
 *
 * Security: store-less dashboard APIs (resolveDashboardStoreId) MUST pass includeCoOwned: false.
 * Those routes treat "the user's active site" as owned, so a co-owned stall there would hand a
 * co-owner owner-only power (billing, domains, theme switch, subdomain).
 */
export async function loadOwnerSites(
  userId: string,
  admin: SupabaseClient,
  opts: { includeCoOwned?: boolean } = {}
): Promise<OwnerSiteRow[]> {
  if (opts.includeCoOwned === false) {
    const { data, error } = await admin
      .from("stores")
      .select("id, owner_id, name, subdomain, branding, current_plan_name, public_status, created_at")
      .eq("owner_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error("Could not load your sites.");
    return (data ?? []) as OwnerSiteRow[];
  }
  const [ownedRes, memberRes] = await Promise.all([
    admin
      .from("stores")
      .select("id, owner_id, name, subdomain, branding, current_plan_name, public_status, created_at")
      .eq("owner_id", userId)
      .order("created_at", { ascending: false }),
    admin
      .from("stall_members")
      .select("store_id")
      .eq("user_id", userId)
      .eq("status", "active"),
  ]);
  if (ownedRes.error) throw new Error("Could not load your sites.");
  const owned = (ownedRes.data ?? []) as OwnerSiteRow[];

  // Ignore missing table error on pre-migration environments; revoked members are filtered out by status = 'active'.
  const memberIds =
    !memberRes.error && Array.isArray(memberRes.data)
      ? (memberRes.data as Array<{ store_id: string }>)
          .map((m) => m.store_id)
          .filter((id) => !owned.some((o) => o.id === id))
      : [];

  if (memberIds.length === 0) return owned;

  const { data: sharedData, error: sharedErr } = await admin
    .from("stores")
    .select("id, owner_id, name, subdomain, branding, current_plan_name, public_status, created_at")
    .in("id", memberIds)
    .neq("public_status", "trashed")
    .order("created_at", { ascending: false });

  if (sharedErr) return owned;
  return [...owned, ...((sharedData ?? []) as OwnerSiteRow[])];
}

/** The owner's active site and the sites they can switch between. */
export async function resolveOwnerSite(
  userId: string,
  admin: SupabaseClient,
  opts: { includeCoOwned?: boolean } = {}
): Promise<{ site: OwnerSiteRow | null; sites: OwnerSiteRow[]; role: "owner" | "co_owner" | null }> {
  const sites = await loadOwnerSites(userId, admin, opts);
  if (sites.length < 2) {
    const site = sites[0] ?? null;
    return { site, sites, role: site ? resolveActiveSiteRole(site, userId) : null };
  }

  const cookieValue = (await cookies()).get(ACTIVE_SITE_COOKIE)?.value ?? null;
  const cookieIsMine = sites.some((s) => s.id.toLowerCase() === cookieValue?.trim().toLowerCase());
  let lastUsedId: unknown;
  if (!cookieIsMine) {
    // New browser, or a cookie that is not one of this user's sites.
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error) throw new Error("Could not load your sites.");
    lastUsedId = data.user?.app_metadata?.[LAST_SITE_METADATA_KEY];
  }
  const site = pickOwnerSite({ sites, cookieValue, lastUsedId });
  return { site, sites, role: site ? resolveActiveSiteRole(site, userId) : null };
}

/** Remember the choice for other browsers. The cookie already holds it here, so a failure is only logged. */
export async function rememberLastSite(userId: string, storeId: string, admin: SupabaseClient): Promise<void> {
  try {
    const { error } = await admin.auth.admin.updateUserById(userId, {
      app_metadata: { [LAST_SITE_METADATA_KEY]: storeId },
    });
    if (error) console.error("[active-site] could not remember the last site", error.message);
  } catch (err) {
    console.error("[active-site] could not remember the last site", err);
  }
}
