import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/server";
import { resolveOwnerSite } from "@/lib/dashboard/ownerSitesServer";
import { isStallStore } from "@/lib/stalls/plans";
import { hasActiveStallSetupAccess } from "@/lib/stalls/setupServiceServer";
import {
  ADMIN_EDIT_COOKIE,
  ADMIN_EDIT_LOG_WINDOW_MS,
  ADMIN_EDIT_MAX_AGE_SECONDS,
  decideActiveStore,
  describeAdminEdit,
  isAdminActingOnClientStore,
  parseAdminEditCookie,
} from "./editStore";

export type AdminEditStore = {
  id: string;
  name: string;
  subdomain: string;
  owner_id: string | null;
  lane?: string | null;
};

export function adminEditCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_EDIT_MAX_AGE_SECONDS,
  };
}

/**
 * The client store an admin is editing right now, or null. Checks the admin
 * flag on every call (service client, so RLS cannot hide the profile row).
 * Clears a stale cookie when it can (Route Handlers and Server Functions).
 */
export async function getAdminEditTarget(
  userId: string,
  admin: SupabaseClient = createAdminClient()
): Promise<AdminEditStore | null> {
  const jar = await cookies();
  const raw = jar.get(ADMIN_EDIT_COOKIE)?.value;
  const storeId = parseAdminEditCookie(raw);
  if (!raw) return null;

  const [profileRes, storeRes] = await Promise.all([
    admin.from("profiles").select("id, is_admin, email").eq("id", userId).maybeSingle(),
    storeId
      ? admin.from("stores").select("id, name, subdomain, owner_id, lane").eq("id", storeId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  // A failed lookup is not "no admin session": falling back to the admin's own
  // store here would send the next save to the wrong store.
  if (profileRes.error || storeRes.error) throw new Error("Could not check which store is being edited.");

  const decision = decideActiveStore<AdminEditStore>({
    profile: profileRes.data as { id: string; is_admin?: boolean | null } | null,
    cookieValue: raw,
    store: (storeRes.data as AdminEditStore | null) ?? null,
  });
  if (decision.mode === "admin") {
    if (isStallStore(decision.store) && decision.store.owner_id !== userId) {
      const profile = profileRes.data as { id: string; is_admin?: boolean | null; email?: string | null } | null;
      const { active } = await hasActiveStallSetupAccess(admin, decision.store.id, {
        id: userId,
        email: profile?.email ?? null,
        is_admin: profile?.is_admin ?? false,
      });
      if (!active) {
        try {
          jar.delete(ADMIN_EDIT_COOKIE);
        } catch {
          // Not writable here (Server Component render). The next API call clears it.
        }
        return null;
      }
    }
    return decision.store;
  }
  if (decision.clearCookie) {
    try {
      jar.delete(ADMIN_EDIT_COOKIE);
    } catch {
      // Not writable here (Server Component render). The next API call clears it.
    }
  }
  return null;
}

/**
 * The store a store-less dashboard API should act on: the admin's chosen client
 * store when admin editing is on, otherwise the user's own active site.
 */
export async function resolveDashboardStoreId(
  userId: string,
  admin: SupabaseClient = createAdminClient()
): Promise<{ storeId: string | null; adminEdit: AdminEditStore | null }> {
  const target = await getAdminEditTarget(userId, admin);
  if (target) return { storeId: target.id, adminEdit: target };
  // Owned sites only: these store-less routes treat the result as owned (see loadOwnerSites).
  // Co-owners reach a shared stall only through /api/dashboard/stores/[id]/* routes that opt in.
  const { site } = await resolveOwnerSite(userId, admin, { includeCoOwned: false });
  return { storeId: site?.id ?? null, adminEdit: null };
}

/**
 * For routes whose guard already let the user through as "owner or admin":
 * a user who is not the owner can only be an admin there, so log the save.
 */
export async function noteNonOwnerSave(input: {
  userId: string;
  store: { id: string; owner_id: string | null } | null | undefined;
  area: string;
  detail?: string | null;
  admin?: SupabaseClient;
}): Promise<void> {
  if (!input.store || input.store.owner_id === input.userId) return;
  await noteAdminEdit({
    profile: { id: input.userId, is_admin: true },
    store: input.store,
    area: input.area,
    detail: input.detail,
    admin: input.admin,
  });
}

/**
 * The "logSaved" step of the owner-or-admin guards. Routes wrap their final
 * response in it: the History line is written only when the save succeeded, so
 * a rejected or failed save never shows up as a change.
 */
export function savedResponseLogger(input: {
  userId: string;
  store: { id: string; owner_id: string | null };
  logAs?: { area: string; detail?: string };
  admin: SupabaseClient;
}) {
  return async function logSaved<R extends Response>(response: R): Promise<R> {
    if (input.logAs && response.ok) {
      await noteNonOwnerSave({
        userId: input.userId,
        store: input.store,
        area: input.logAs.area,
        detail: input.logAs.detail,
        admin: input.admin,
      });
    }
    return response;
  };
}

/**
 * Write one line to the store's History tab (store_admin_actions) when an admin saves
 * something on a store they do not own. Repeat saves of the same thing within
 * ten minutes (autosave) share one line. Never throws: logging must not block a save.
 */
export async function noteAdminEdit(input: {
  profile: { id: string; is_admin?: boolean | null } | null | undefined;
  store: { id: string; owner_id: string | null } | null | undefined;
  area: string;
  detail?: string | null;
  admin?: SupabaseClient;
}): Promise<void> {
  if (!isAdminActingOnClientStore(input.profile, input.store)) return;
  try {
    const admin = input.admin ?? createAdminClient();
    const what = describeAdminEdit(input.area, input.detail);
    const since = new Date(Date.now() - ADMIN_EDIT_LOG_WINDOW_MS).toISOString();
    const { data: recent } = await admin
      .from("store_admin_actions")
      .select("id")
      .eq("store_id", input.store!.id)
      .eq("admin_user_id", input.profile!.id)
      .eq("action_type", "admin_edit")
      .eq("action_details->>what", what)
      .gte("created_at", since)
      .limit(1);
    if (recent && recent.length > 0) return;
    const { error } = await admin.from("store_admin_actions").insert({
      store_id: input.store!.id,
      action_type: "admin_edit",
      action_details: { what, area: input.area },
      admin_user_id: input.profile!.id,
    });
    if (error) console.error("[admin-edit] could not write History entry", error.message);
  } catch (err) {
    console.error("[admin-edit] could not write History entry", err);
  }
}
