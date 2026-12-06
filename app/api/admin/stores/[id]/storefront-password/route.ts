import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { clearHostResolutionCache } from "@/lib/stores/hostname";
import { hashStorefrontPassword } from "@/lib/storefront/access";
import { handleAdminAccessGet, handleAdminAccessPatch, type AdminAccessDeps } from "@/lib/storefront/adminAccessHandler";
import { sealGeneratedPassword } from "@/lib/storefront/passwordSecret";
import { getEffectiveState } from "@/lib/stores/storeState";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

async function dependencies(): Promise<AdminAccessDeps> {
  const session = await createServerSupabaseClient();
  const db: SupabaseClient = createAdminClient();

  return {
    async getAdminUserId() {
      const { data: { user }, error } = await session.auth.getUser();
      if (error || !user) return { status: 401 };
      const { data: profile } = await db.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
      return profile?.is_admin === true ? { userId: user.id } : { status: 403 };
    },
    async findStore(id) {
      const { data: store, error } = await db.from("stores")
        .select("id, subdomain, access_mode, storefront_password_version, storefront_password_set_at, is_disabled, public_status, billing_status")
        .eq("id", id).maybeSingle();
      if (error) throw error;
      if (!store) return null;
      const { data: secret, error: secretError } = await db.from("store_access_secrets")
        .select("store_id").eq("store_id", id).maybeSingle();
      if (secretError) throw secretError;
      const state = getEffectiveState(store);
      return { ...store, hasSecret: Boolean(secret), blocked: state === "disabled" || state === "suspended_unpaid" || state === "trashed" || state === "paused_full" };
    },
    async sealPassword(password, id) {
      return sealGeneratedPassword(await hashStorefrontPassword(password), password, id, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "");
    },
    async upsertSecret(storeId, hash, now) {
      const { error } = await db.from("store_access_secrets").upsert({
        store_id: storeId, password_hash: hash, updated_at: now,
      }, { onConflict: "store_id" });
      return { error: error?.message ?? null };
    },
    async deleteSecret(storeId) {
      const { error } = await db.from("store_access_secrets").delete().eq("store_id", storeId);
      return { error: error?.message ?? null };
    },
    async updateStoreIfVersion(storeId, version, patch) {
      const query = db.from("stores").update(patch).eq("id", storeId);
      const guard = version === null ? query.is("storefront_password_version", null) : query.eq("storefront_password_version", version);
      const { data, error } = await guard.select("id").maybeSingle();
      return { error: error?.message ?? null, stale: !error && !data };
    },
    clearHostCache: clearHostResolutionCache,
    logAction: (input) => logStoreAction(db, input),
  };
}

export async function GET(_request: Request, { params }: Params) {
  return handleAdminAccessGet((await params).id, await dependencies());
}

export async function PATCH(request: Request, { params }: Params) {
  return handleAdminAccessPatch(request, (await params).id, await dependencies());
}
