import "server-only";
import { withWorkLink } from "@/lib/portfolio/workMenu";
import { DEFAULT_UI_STRINGS } from "@/lib/themes/uiStrings";

import { cache } from "react";
import { cookies } from "next/headers";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { getEffectiveState, isStorePubliclyAccessible } from "@/lib/stores/storeState";
import { ACCESS_COOKIE, verifyAccessToken } from "./access";
import { resolveStorefront, resolveStorefrontShell } from "./resolveStoreConfig";
import { getStorefrontSessionRole } from "./storefrontSession";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { recordStorefrontPageView } from "@/lib/billing/usage";
import { applyStorefrontAccessNewsletterLock } from "@/lib/themes/newsletterPlanLock";

const getSessionRole = cache(async (ownerId: string | null) =>
  getStorefrontSessionRole(
    await createServerSupabaseClient(),
    ownerId ? { owner_id: ownerId } : null
  )
);

export const getStorefrontRequest = cache(async (subdomain: string) => {
  const admin = createAdminClient();
  const { data: store, error } = await admin
    .from("stores")
    .select("id, owner_id, subdomain, name, description, logo_url, branding, current_plan_name, public_status, public_notice_copy, billing_status, is_disabled, access_mode, storefront_password_version, storefront_page, trial_ends_at, created_at, stall_closed_at, stall_paused, lane, bookings_addon_active, bookings_addon_admin_grant")
    .eq("subdomain", subdomain.toLowerCase())
    .maybeSingle();

  // A read error (for example a statement timeout) is not "no store": throw so the error page can retry.
  if (error) throw error;
  if (!store || (store.access_mode !== "public" && store.access_mode !== "password")) {
    return null;
  }

  const state = getEffectiveState(store);
  let ownerPreview = false;
  let client = null;

  if (isStorePubliclyAccessible(state)) {
    client = await createServerSupabaseClient();
  } else if (state === "password_locked") {
    const version = store.storefront_password_version;
    const token = (await cookies()).get(ACCESS_COOKIE)?.value;
    const unlocked = typeof version === "number" &&
      await verifyAccessToken(token, { storeId: store.id, version });
    ownerPreview = !unlocked && Boolean(await getSessionRole(store.owner_id));
    if (unlocked || ownerPreview) client = admin;
  }

  return {
    store,
    state,
    isSiteMode: isSiteModeStore(store),
    ownerPreview,
    client,
    isAdmin: async () => Boolean(await getSessionRole(null)),
  };
});

export const getStorefrontCatalog = cache(async (subdomain: string) => {
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;

  const resolved = await applyStorefrontAccessNewsletterLock(
    access.store,
    await resolveStorefront(access.client, access.store.id)
  );
  let catalog = resolved;
  if (resolved && access.isSiteMode) {
    const { count } = await access.client
      .from("store_projects")
      .select("id", { count: "exact", head: true })
      .eq("store_id", access.store.id)
      .eq("is_visible", true);
    catalog = { ...resolved, headerPages: withWorkLink(resolved.headerPages, (count ?? 0) > 0, DEFAULT_UI_STRINGS.work) };
  }
  if (resolved && !access.ownerPreview) {
    const admin = createAdminClient();
    void recordStorefrontPageView(
      admin,
      access.store.id,
      resolved.config?.themeConfig?.theme_code
    ).catch(() => {});
  }
  return catalog;
});

/**
 * Shell for cart and checkout: theme config, header and footer pages.
 * Deliberately does NOT record a page view (that adds the theme's page weight to the
 * store's monthly bandwidth) and does NOT load the product list.
 */
export const getStorefrontShell = cache(async (subdomain: string) => {
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  // Decide newsletter access from access.store (which has current_plan_name), not config.store.
  return applyStorefrontAccessNewsletterLock(
    access.store,
    await resolveStorefrontShell(access.client, access.store.id)
  );
});

export const storefrontNoIndex ={ robots: { index: false, follow: false } };

type StorefrontRequest = NonNullable<Awaited<ReturnType<typeof getStorefrontRequest>>>;

export function getPasswordPageStore(store: StorefrontRequest["store"]) {
  return {
    name: store.name,
    logoUrl: store.logo_url,
    headline: store.storefront_page?.headline,
    message: store.storefront_page?.message,
    subdomain: store.subdomain,
    accentColor: store.branding?.accentColor,
  };
}
