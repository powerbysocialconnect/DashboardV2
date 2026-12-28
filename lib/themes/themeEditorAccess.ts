import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { savedResponseLogger } from "@/lib/admin/editStoreServer";
import { isStallStore, readStallUpgrade } from "@/lib/stalls/plans";
import { STALL_SETUP_NOT_BOOKED_ERROR } from "@/lib/stalls/setupService";
import { hasActiveStallSetupAccess } from "@/lib/stalls/setupServiceServer";
import {
  isActiveStallCoOwner,
  recordStallAudit,
  type StallActorRole,
} from "@/lib/stalls/members";

/**
 * Owner (or admin) check for a store's theme editor API. Trashed stores are
 * blocked for non-admins. Returns an error status, or the user and admin client.
 */
/**
 * logAs: pass on saves, and return the final response through access.logSaved(...).
 * When an admin saves on a store they do not own, one line goes to that store's
 * History tab, only if the response is a success.
 */
export const STALL_OWNER_ONLY_ERROR = "Only the stall owner can do this.";

/**
 * Co-owner access is opt-in. Routes that a co-owner may use (items, orders, messages,
 * settings, shipping, styling, discounts, sales) pass `{ allowCoOwner: true }`. Every other
 * caller (billing, payouts, domains, theme purchases, setup service, imports) stays
 * owner-or-admin, so a new route can never leak owner-only power by default.
 */
export async function assertStoreOwnerOrAdmin(
  storeId: string,
  logAs?: { area: string; detail?: string },
  opts?: { allowCoOwner?: boolean }
) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized", status: 401 } as const;
  }

  const admin = createAdminClient();
  const [{ data: store }, { data: profile }] = await Promise.all([
    admin
      .from("stores")
      .select("id, owner_id, public_status, lane, current_plan_name, branding, stall_upgrade")
      .eq("id", storeId)
      .maybeSingle(),
    admin.from("profiles").select("is_admin, email").eq("id", user.id).maybeSingle(),
  ]);

  if (!store) {
    return { error: "Store not found", status: 404 } as const;
  }

  const isOwner = store.owner_id === user.id;
  const isAdmin = profile?.is_admin === true;
  const isStall = isStallStore(store);
  // Co-owners of a stall that became a store keep the access they had.
  const wasStall = readStallUpgrade(store) !== null;
  const isActiveCoOwner =
    !isOwner && (isStall || wasStall) ? await isActiveStallCoOwner(admin, store.id, user.id) : false;

  if (isActiveCoOwner && !isAdmin && opts?.allowCoOwner !== true) {
    return { error: STALL_OWNER_ONLY_ERROR, status: 403 } as const;
  }
  // A co-owner counts as a co-owner only on routes that opt in; elsewhere an admin who also
  // happens to be a co-owner goes through the normal admin path.
  const isCoOwner = isActiveCoOwner && opts?.allowCoOwner === true;

  if (!isOwner && !isCoOwner && !isAdmin) {
    return { error: "Forbidden", status: 403 } as const;
  }

  if (store.public_status === "trashed" && !isAdmin) {
    return { error: "Store is in trash", status: 403 } as const;
  }

  let setupRequest = null;
  if (isStall && !isOwner && !isCoOwner) {
    const { active, request } = await hasActiveStallSetupAccess(admin, store.id, {
      id: user.id,
      email: profile?.email ?? user.email ?? null,
      is_admin: isAdmin,
    });
    if (!active) {
      return { error: STALL_SETUP_NOT_BOOKED_ERROR, status: 403 } as const;
    }
    setupRequest = request;
  }

  const memberRole: StallActorRole = isOwner ? "owner" : isCoOwner ? "co_owner" : "admin";
  const adminLogger = savedResponseLogger({ userId: user.id, store, logAs, admin });
  const logSaved = async <R extends Response>(response: R): Promise<R> => {
    if (logAs && response.ok) {
      if (memberRole === "admin") {
        await adminLogger(response);
      }
      if (isStall || wasStall) {
        await recordStallAudit(admin, {
          storeId: store.id,
          actorUserId: user.id,
          actorEmail: profile?.email ?? user.email ?? null,
          actorRole: memberRole,
          area: logAs.area,
          summary: logAs.detail || logAs.area,
        });
      }
    }
    return response;
  };

  return { user, admin, isAdmin, isCoOwner, memberRole, store, setupRequest, logSaved } as const;
}
