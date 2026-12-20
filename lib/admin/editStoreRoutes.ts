import type { SupabaseClient } from "@supabase/supabase-js";
import { decideAdminEditStart, isStoreId, parseAdminEditCookie } from "./editStore";
import { isStallStore } from "@/lib/stalls/plans";
import {
  computeFounderOverrideUntil,
  decideStallAdminEditAccess,
  isFounderForStallOverride,
  sanitizeOverrideReason,
} from "@/lib/stalls/setupService";
import { loadStallSetupRequests } from "@/lib/stalls/setupServiceServer";

export type RouteOutcome = {
  status: number;
  body: Record<string, unknown>;
  /** Store id to put in the admin edit cookie. */
  setCookie?: string;
  clearCookie?: boolean;
};

async function loadProfile(admin: SupabaseClient, userId: string) {
  const { data } = await admin.from("profiles").select("id, is_admin, email").eq("id", userId).maybeSingle();
  return (data as { id: string; is_admin: boolean | null; email?: string | null } | null) ?? null;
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

/** POST /api/admin/edit-store: an admin picks a client store or stall to edit. */
export async function startAdminEdit(input: {
  userId: string | null;
  storeId: unknown;
  founderOverride?: boolean;
  overrideReason?: unknown;
  admin: SupabaseClient;
}): Promise<RouteOutcome> {
  const profile = input.userId ? await loadProfile(input.admin, input.userId) : null;
  // Only look the store up for an admin with a valid id, so a non-admin learns nothing about it.
  const mayLookUp = Boolean(profile?.is_admin) && isStoreId(input.storeId);
  const { data: store } = mayLookUp
    ? await input.admin
        .from("stores")
        .select("id, name, subdomain, owner_id, lane")
        .eq("id", String(input.storeId))
        .maybeSingle()
    : { data: null };
  const decision = decideAdminEditStart({ profile, storeId: input.storeId, store: store as any });
  if (!decision.ok) return { status: decision.status, body: { error: decision.error } };

  const stallMode = isStallStore(store as { lane?: string | null });
  if (stallMode && store && store.owner_id !== profile!.id) {
    const requests = await loadStallSetupRequests(input.admin, decision.storeId);
    const now = new Date();
    const isFounder = isFounderForStallOverride(profile);
    const accessDecision = decideStallAdminEditAccess({
      isStall: true,
      isOwner: false,
      isAdmin: Boolean(profile?.is_admin),
      actorUserId: profile!.id,
      isFounder,
      requests,
      now,
      founderOverride: input.founderOverride
        ? {
            requested: true,
            isFounder,
            reason: input.overrideReason,
          }
        : undefined,
    });
    if (!accessDecision.allowed) {
      return {
        status: accessDecision.status,
        body: { error: accessDecision.error, ...(accessDecision.code ? { code: accessDecision.code } : {}) },
      };
    }

    if (accessDecision.reason === "founder_override_start") {
      const cleanReason = sanitizeOverrideReason(input.overrideReason)!;
      const nowIso = now.toISOString();
      const { error: ovError } = await input.admin.from("stall_setup_requests").insert({
        store_id: decision.storeId,
        owner_id: store.owner_id,
        status: "in_progress",
        paid_at: nowIso,
        started_at: nowIso,
        access_until: computeFounderOverrideUntil(now),
        is_founder_override: true,
        override_reason: cleanReason,
        override_by: profile!.id,
        updated_at: nowIso,
      });
      if (ovError) {
        console.error("[admin-edit] founder override insert failed", ovError.message);
        return { status: 500, body: { error: "Could not start founder override." } };
      }
      await Promise.all([
        audit(input.admin, {
          actorId: profile!.id,
          storeId: decision.storeId,
          action: "founder_override_edit_started",
          what: `Founder override: ${cleanReason}`,
        }),
        input.admin.from("stall_admin_audit_log").insert({
          store_id: decision.storeId,
          admin_id: profile!.id,
          action: "founder_override_edit_started",
          reason: cleanReason,
        }),
      ]);
    } else if (accessDecision.request?.status === "paid") {
      const nowIso = now.toISOString();
      await input.admin
        .from("stall_setup_requests")
        .update({ status: "in_progress", started_at: nowIso, updated_at: nowIso })
        .eq("id", accessDecision.request.id)
        .eq("status", "paid");
    }
  }

  await audit(input.admin, {
    actorId: profile!.id,
    storeId: decision.storeId,
    action: "admin_edit_started",
    what: stallMode ? "Opened the stall dashboard as admin" : "Opened the store dashboard as admin",
  });
  return {
    status: 200,
    body: {
      ok: true,
      redirect: stallMode ? "/dashboard/stall" : "/dashboard",
      store: { id: store!.id, name: (store as any).name, isStall: stallMode },
    },
    setCookie: decision.storeId,
  };
}

/** DELETE /api/admin/edit-store: leave admin editing and go back to the store/stall admin page. */
export async function exitAdminEdit(input: {
  userId: string | null;
  cookieValue: string | null | undefined;
  admin: SupabaseClient;
}): Promise<RouteOutcome> {
  const storeId = parseAdminEditCookie(input.cookieValue);
  let isStall = false;
  if (input.userId && storeId) {
    const [profile, storeRes] = await Promise.all([
      loadProfile(input.admin, input.userId),
      input.admin.from("stores").select("id, lane").eq("id", storeId).maybeSingle(),
    ]);
    isStall = isStallStore(storeRes.data as { lane?: string | null } | null);
    if (profile?.is_admin) {
      await audit(input.admin, {
        actorId: profile.id,
        storeId,
        action: "admin_edit_ended",
        what: "Left admin editing",
      });
    }
  }
  const redirect = isStall
    ? "/admin/stalls"
    : storeId && isStoreId(storeId)
    ? `/admin/stores/${storeId}`
    : "/admin/stores";
  return {
    status: 200,
    body: { ok: true, redirect },
    clearCookie: true,
  };
}
