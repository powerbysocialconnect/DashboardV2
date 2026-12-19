import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ACTIVE_SITE_COOKIE,
  ACTIVE_SITE_MAX_AGE_SECONDS,
  LAST_SITE_METADATA_KEY,
  pickOwnerSite,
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

/** Every site this user owns, newest first. Throws when the lookup fails: never guess. */
export async function loadOwnerSites(userId: string, admin: SupabaseClient): Promise<OwnerSiteRow[]> {
  const { data, error } = await admin
    .from("stores")
    .select("id, name, subdomain, branding, current_plan_name, public_status, created_at")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load your sites.");
  return (data ?? []) as OwnerSiteRow[];
}

/** The owner's active site and the sites they can switch between. */
export async function resolveOwnerSite(
  userId: string,
  admin: SupabaseClient
): Promise<{ site: OwnerSiteRow | null; sites: OwnerSiteRow[] }> {
  const sites = await loadOwnerSites(userId, admin);
  if (sites.length < 2) return { site: sites[0] ?? null, sites };

  const cookieValue = (await cookies()).get(ACTIVE_SITE_COOKIE)?.value ?? null;
  const cookieIsMine = sites.some((s) => s.id.toLowerCase() === cookieValue?.trim().toLowerCase());
  let lastUsedId: unknown;
  if (!cookieIsMine) {
    // New browser, or a cookie that is not one of this user's sites.
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error) throw new Error("Could not load your sites.");
    lastUsedId = data.user?.app_metadata?.[LAST_SITE_METADATA_KEY];
  }
  return { site: pickOwnerSite({ sites, cookieValue, lastUsedId }), sites };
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
