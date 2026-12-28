import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { getThemeByCode } from "@/lib/themes/registry";
import { buildDefaultThemeConfig } from "@/lib/themes/resolveThemeConfig";
import { extractRawSiteContent } from "@/lib/themes/siteStarterLayout";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { getThemeAccess, isHeadlessStore } from "@/lib/billing/plans";
import { loadThemeAccessMap, loadThemePlanRequirements } from "@/lib/billing/themePlanRequirements.server";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { applyThemeStarterPages } from "@/lib/themes/applyThemeStarterPages";
import { isStoreOnScreen, STORE_CHANGED_ERROR } from "@/lib/admin/editStore";
import { noteAdminEdit, resolveDashboardStoreId } from "@/lib/admin/editStoreServer";
import { isStallStore, readStallUpgrade } from "@/lib/stalls/plans";
import {
  doesSetupRequestAllowStyling,
  STALL_SETUP_STYLING_LOCKED_ERROR,
} from "@/lib/stalls/setupService";
import { hasActiveStallSetupAccess } from "@/lib/stalls/setupServiceServer";
import { stallThemeGate } from "@/lib/stalls/themeGate";

/** The owner's active site, or the client store an admin is editing. */
async function findOwnedStore(userId: string) {
  const adminClient = createAdminClient();
  const { storeId, adminEdit } = await resolveDashboardStoreId(userId, adminClient);
  if (!storeId) return { adminClient, store: null, adminEdit };
  const { data: store } = await adminClient
    .from("stores")
    .select("id, owner_id, subdomain, current_plan_name, custom_storefront_url, lane, stall_upgrade, branding")
    .eq("id", storeId)
    .maybeSingle();
  return { adminClient, store, adminEdit };
}

/** Theme access for the signed-in owner's store, from the same rule the PUT below enforces. */
export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { adminClient, store } = await findOwnedStore(user.id);
    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const entitlements = await getStoreEntitlements(
      adminClient,
      store.id,
      resolveStorePlan(store).slug
    );
    const { data: savedConfig } = await adminClient
      .from("store_theme_configs")
      .select("theme_code")
      .eq("store_id", store.id)
      .maybeSingle();
    const themes = await loadThemeAccessMap(entitlements.planSlug, savedConfig?.theme_code, isHeadlessStore(store), store.id);
    // A store that was a stall can always go back to the design it had.
    const hadTheme = readStallUpgrade(store)?.theme;
    if (hadTheme && themes[hadTheme]) themes[hadTheme] = { ...themes[hadTheme], allowed: true, requiredPlan: null };

    return NextResponse.json({ planSlug: entitlements.planSlug, themes });
  } catch {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const themeCode = String(body?.themeCode || "").toLowerCase();
    const themeDef = getThemeByCode(themeCode);

    if (!themeDef) {
      return NextResponse.json({ error: "Unknown theme code" }, { status: 400 });
    }

    const { adminClient, store, adminEdit } = await findOwnedStore(user.id);

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }
    if (!isStoreOnScreen(body?.storeId, store.id)) {
      return NextResponse.json({ error: STORE_CHANGED_ERROR }, { status: 409 });
    }
    if (adminEdit && isStallStore(store) && store.owner_id !== user.id) {
      const setup = await hasActiveStallSetupAccess(adminClient, store.id, {
        id: user.id,
        email: user.email ?? null,
        is_admin: true,
      });
      if (!setup.active || !doesSetupRequestAllowStyling(setup.request)) {
        return NextResponse.json(
          { error: STALL_SETUP_STYLING_LOCKED_ERROR, code: "STALL_SETUP_STYLING_LOCKED" },
          { status: 403 }
        );
      }
    }

    const entitlements = await getStoreEntitlements(
      adminClient,
      store.id,
      resolveStorePlan(store).slug
    );

    const requirements = await loadThemePlanRequirements();
    const { data: savedConfig } = await adminClient
      .from("store_theme_configs")
      .select("theme_code")
      .eq("store_id", store.id)
      .maybeSingle();
    // A stall's themes are bought or included by plan (lib/stalls/themeShop.ts), checked here on the server.
    const stallGate = await stallThemeGate(adminClient, store, themeDef.code, savedConfig?.theme_code);
    if (stallGate.handled && !stallGate.allowed) {
      return NextResponse.json(stallGate.body, { status: 403 });
    }
    const access = stallGate.handled
      ? { allowed: true as const, requiredPlan: undefined }
      : getThemeAccess(
          entitlements.planSlug,
          themeDef.code,
          requirements[themeDef.code],
          Boolean(themeDef.websiteOnly),
          savedConfig?.theme_code,
          isHeadlessStore(store)
        );

    if (!access.allowed) {
      const requiredPlan = access.requiredPlan || "a higher plan";
      return NextResponse.json(
        {
          error: `The ${themeDef.name} theme requires ${requiredPlan} or higher.`,
          requiresUpgrade: true,
          requiredPlan,
        },
        { status: 403 }
      );
    }

    const { data: existingConfig } = await adminClient
      .from("store_theme_configs")
      .select("theme_code, theme_settings")
      .eq("store_id", store.id)
      .maybeSingle();

    const shouldInitDefaults =
      !existingConfig ||
      existingConfig.theme_code !== themeDef.code ||
      !existingConfig.theme_settings;

    const defaults = shouldInitDefaults
      ? buildDefaultThemeConfig(themeDef, { live: isStallStore(store) })
      : null;
    const existingSiteContent = shouldInitDefaults
      ? extractRawSiteContent(existingConfig?.theme_settings)
      : null;

    const nextThemeSettings = defaults
      ? {
          themeCode: defaults.themeCode,
          version: defaults.version,
          tokens: defaults.tokens,
          sections: {
            ...defaults.sections,
            ...(existingSiteContent ? { site_content: existingSiteContent } : {}),
          },
          ...(existingSiteContent ? { siteContent: existingSiteContent } : {}),
        }
      : undefined;

    const { error: upsertError } = await adminClient
      .from("store_theme_configs")
      .upsert(
        {
          store_id: store.id,
          theme_code: themeDef.code,
          ...(nextThemeSettings ? { theme_settings: nextThemeSettings } : {}),
          ...(existingConfig?.theme_code !== themeDef.code ? { homepage_layout: [] } : {}),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "store_id" }
      );

    if (upsertError) {
      return NextResponse.json(
        { error: upsertError.message || "Failed to update theme" },
        { status: 500 }
      );
    }

    if (existingConfig?.theme_code !== themeDef.code) {
      await applyThemeStarterPages(adminClient, store.id, themeDef.code);
    }

    if (store.subdomain) {
      revalidatePath(`/store/${store.subdomain}`, "layout");
    }

    // Re-saving the same theme changes nothing, so it gets no History line.
    if (adminEdit && existingConfig?.theme_code !== themeDef.code) {
      await noteAdminEdit({
        profile: { id: user.id, is_admin: true },
        store,
        area: "Theme",
        detail: `Switched to ${themeDef.name}`,
        admin: adminClient,
      });
    }

    return NextResponse.json({
      themeCode: themeDef.code,
      subdomain: store.subdomain,
    });
  } catch {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
