import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { getThemeByCode } from "@/lib/themes/registry";
import { buildDefaultThemeConfig } from "@/lib/themes/resolveThemeConfig";
import { extractRawSiteContent } from "@/lib/themes/siteStarterLayout";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { getThemeAccess } from "@/lib/billing/plans";
import { loadThemeAccessMap, loadThemePlanRequirements } from "@/lib/billing/themePlanRequirements.server";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { applyThemeStarterPages } from "@/lib/themes/applyThemeStarterPages";

async function findOwnedStore(userId: string) {
  const adminClient = createAdminClient();
  const { data: store } = await adminClient
    .from("stores")
    .select("id, owner_id, subdomain, current_plan_name")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return { adminClient, store };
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
    const themes = await loadThemeAccessMap(entitlements.planSlug);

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

    const { adminClient, store } = await findOwnedStore(user.id);

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const entitlements = await getStoreEntitlements(
      adminClient,
      store.id,
      resolveStorePlan(store).slug
    );

    const requirements = await loadThemePlanRequirements();
    const access = getThemeAccess(entitlements.planSlug, themeDef.code, requirements[themeDef.code]);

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

    const defaults = shouldInitDefaults ? buildDefaultThemeConfig(themeDef) : null;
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

    return NextResponse.json({
      themeCode: themeDef.code,
      subdomain: store.subdomain,
    });
  } catch {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
