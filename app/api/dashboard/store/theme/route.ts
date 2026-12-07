import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { getThemeByCode } from "@/lib/themes/registry";
import { buildDefaultThemeConfig } from "@/lib/themes/resolveThemeConfig";
import { extractRawSiteContent } from "@/lib/themes/siteStarterLayout";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { canUseTheme } from "@/lib/billing/plans";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";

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

    const adminClient = createAdminClient();
    const { data: store } = await adminClient
      .from("stores")
      .select("id, owner_id, subdomain, current_plan_name")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const entitlements = await getStoreEntitlements(
      adminClient,
      store.id,
      resolveStorePlan(store).slug
    );

    if (!canUseTheme(entitlements.planSlug, themeDef.code)) {
      const requiredPlan = themeDef.minPlan || "Pro Store";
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
