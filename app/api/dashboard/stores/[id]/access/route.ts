import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { clearHostResolutionCache } from "@/lib/stores/hostname";
import { hashStorefrontPassword } from "@/lib/storefront/access";
import { handleAccessGet, handleAccessPatch, type AccessHandlerDeps } from "@/lib/storefront/accessHandler";
import { sealGeneratedPassword, unsealGeneratedPassword } from "@/lib/storefront/passwordSecret";
import { choosePlan, getActivePublishPlan, publicationPending, requiresPublishedVision } from "@/lib/storefront/publishEligibility";

export const runtime = "nodejs";

type RouteParams = { params: Promise<{ id: string }> };

async function dependencies(): Promise<AccessHandlerDeps> {
  const userClient = await createServerSupabaseClient();
  const admin: SupabaseClient = createAdminClient();
  const passwordKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  return {
    getAuthenticatedUserId: async () => {
      const { data: { user }, error } = await userClient.auth.getUser();
      return error ? null : user?.id ?? null;
    },
    findStoreById: async (id) => {
      const { data: store, error } = await admin
        .from("stores")
        .select("id, owner_id, subdomain, access_mode, storefront_password_version, storefront_page, current_plan_name, billing_status, grace_ends_at")
        .eq("id", id)
        .maybeSingle();

      if (error || !store) return null;

      const { data: secret, error: secretError } = await admin.from("store_access_secrets")
        .select("password_hash")
        .eq("store_id", store.id)
        .maybeSingle();
      if (secretError) return null;

      return { ...store, storefront_password_hash: secret?.password_hash ?? null };
    },
    isAdminUser: async (userId) => {
      const { data } = await admin.from("profiles").select("is_admin").eq("id", userId).maybeSingle();
      return Boolean(data?.is_admin);
    },
    getPublishingBlock: async (store) => {
      const [billing, override] = await Promise.all([
        admin.from("profiles")
          .select("stripe_subscription_id, subscription_status, subscription_plan, subscription_current_period_end, has_used_launch_store, has_used_starter_site, launch_store_payment_date, starter_site_payment_date")
          .eq("id", store.owner_id)
          .maybeSingle(),
        admin.rpc("get_active_admin_plan_override", { p_user_id: store.owner_id })
          .maybeSingle<{ plan_slug: string; expires_at: string }>(),
      ]);
      if (billing.error || override.error) throw new Error("Billing state unavailable");
      const plan = getActivePublishPlan(store, billing.data, override.data);
      if (!plan) return choosePlan;
      if (!requiresPublishedVision(plan)) return null;

      const { data: published, error } = await admin.from("vision_forms")
        .select("id")
        .eq("user_id", store.owner_id)
        .ilike("subdomain", store.subdomain.replace(/[\\%_]/g, "\\$&"))
        .eq("is_published", true)
        .limit(1)
        .maybeSingle();
      if (error) throw new Error("Vision publication state unavailable");
      return published ? null : publicationPending;
    },
    hashPassword: async (password, id, generated) => {
      const hash = await hashStorefrontPassword(password);
      return generated ? sealGeneratedPassword(hash, password, id, passwordKey) : hash;
    },
    revealGeneratedPassword: (store) => store.storefront_password_hash
      ? unsealGeneratedPassword(store.storefront_password_hash, store.id, passwordKey)
      : null,
    updateStoreAccess: async (id, patch) => {
      const { storefront_password_hash, ...storePatch } = patch;
      if (storefront_password_hash) {
        const { error } = await admin.from("store_access_secrets").upsert({
          store_id: id,
          password_hash: storefront_password_hash,
          updated_at: patch.updated_at,
        }, { onConflict: "store_id" });
        if (error) return { error: "Could not save the storefront password." };
      }

      const { error } = await admin.from("stores").update(storePatch).eq("id", id);
      return { error: error ? "Could not update storefront access." : null };
    },
    clearHostCache: clearHostResolutionCache,
    logAction: async (input) => { await logStoreAction(admin, input); },
  };
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  return handleAccessGet(request, id, await dependencies());
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  return handleAccessPatch(request, id, await dependencies());
}
