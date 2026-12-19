import type { SupabaseClient } from "@supabase/supabase-js";
import { decideAdminEditStart, isStoreId, parseAdminEditCookie } from "./editStore";

export type RouteOutcome = {
  status: number;
  body: Record<string, unknown>;
  /** Store id to put in the admin edit cookie. */
  setCookie?: string;
  clearCookie?: boolean;
};

async function loadProfile(admin: SupabaseClient, userId: string) {
  const { data } = await admin.from("profiles").select("id, is_admin").eq("id", userId).maybeSingle();
  return (data as { id: string; is_admin: boolean | null } | null) ?? null;
}

/** One line in the store's History tab ("Admin Actions", table store_admin_actions). */
async function audit(admin: SupabaseClient, row: { actorId: string; storeId: string; action: string; what: string }) {
  const { error } = await admin.from("store_admin_actions").insert({
    store_id: row.storeId,
    action_type: row.action,
    action_details: { what: row.what },
    admin_user_id: row.actorId,
  });
  if (error) console.error("[admin-edit] history insert failed", error.message);
}

/** POST /api/admin/edit-store: an admin picks a client store to edit. */
export async function startAdminEdit(input: {
  userId: string | null;
  storeId: unknown;
  admin: SupabaseClient;
}): Promise<RouteOutcome> {
  const profile = input.userId ? await loadProfile(input.admin, input.userId) : null;
  // Only look the store up for an admin with a valid id, so a non-admin learns nothing about it.
  const mayLookUp = Boolean(profile?.is_admin) && isStoreId(input.storeId);
  const { data: store } = mayLookUp
    ? await input.admin
        .from("stores")
        .select("id, name, subdomain, owner_id")
        .eq("id", String(input.storeId))
        .maybeSingle()
    : { data: null };
  const decision = decideAdminEditStart({ profile, storeId: input.storeId, store: store as any });
  if (!decision.ok) return { status: decision.status, body: { error: decision.error } };

  await audit(input.admin, {
    actorId: profile!.id,
    storeId: decision.storeId,
    action: "admin_edit_started",
    what: "Opened the store dashboard as admin",
  });
  return {
    status: 200,
    body: { ok: true, redirect: "/dashboard", store: { id: store!.id, name: (store as any).name } },
    setCookie: decision.storeId,
  };
}

/** DELETE /api/admin/edit-store: leave admin editing and go back to the store's admin page. */
export async function exitAdminEdit(input: {
  userId: string | null;
  cookieValue: string | null | undefined;
  admin: SupabaseClient;
}): Promise<RouteOutcome> {
  const storeId = parseAdminEditCookie(input.cookieValue);
  if (input.userId && storeId) {
    const profile = await loadProfile(input.admin, input.userId);
    if (profile?.is_admin) {
      await audit(input.admin, {
        actorId: profile.id,
        storeId,
        action: "admin_edit_ended",
        what: "Left admin editing",
      });
    }
  }
  return {
    status: 200,
    body: { ok: true, redirect: storeId && isStoreId(storeId) ? `/admin/stores/${storeId}` : "/admin/stores" },
    clearCookie: true,
  };
}
