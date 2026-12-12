import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { getThemeByCode } from "@/lib/themes/registry";
import { themeHasFooter } from "@/lib/themes/merchantBrandingSchema";
import { planBrandUpdate, readBrowserIcon, readPricesIncludeVat, readSocialLinks } from "@/lib/stores/brandSettings";

/**
 * Brand and logo: store name, logo, browser icon and social links.
 * This route never reads or writes store_theme_configs, so saving here cannot
 * change theme colours, fonts or sections, and an older theme draft cannot be
 * affected by it.
 */

async function loadBrand(admin: SupabaseClient, storeId: string) {
  const [{ data: store }, { data: themeConfig }] = await Promise.all([
    admin
      .from("stores")
      .select("id, name, subdomain, logo_url, branding, social_links")
      .eq("id", storeId)
      .maybeSingle(),
    admin.from("store_theme_configs").select("theme_code").eq("store_id", storeId).maybeSingle(),
  ]);
  return { store, themeCode: (themeConfig?.theme_code as string | undefined) || "core" };
}

export async function GET(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id: storeId } = await props.params;
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    const { store, themeCode } = await loadBrand(access.admin, storeId);
    if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const themeDef = getThemeByCode(themeCode) || getThemeByCode("core");
    return NextResponse.json({
      storeId: store.id,
      name: store.name || "",
      logoUrl: store.logo_url || "",
      faviconUrl: readBrowserIcon(store.branding),
      pricesIncludeVat: readPricesIncludeVat(store.branding),
      socialLinks: readSocialLinks(store.social_links),
      hasFooter: themeDef ? themeHasFooter(themeDef) : true,
      themeCode,
    });
  } catch (err) {
    console.error("[dashboard/brand GET]", err);
    return NextResponse.json({ error: "Failed to load brand settings" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id: storeId } = await props.params;
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { store } = await loadBrand(access.admin, storeId);
    if (!store) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const plan = planBrandUpdate(store, body);
    if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: 400 });
    if (plan.fields.length === 0) {
      return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
    }

    const { error } = await access.admin
      .from("stores")
      .update({ ...plan.update, updated_at: new Date().toISOString() })
      .eq("id", storeId);
    if (error) throw error;

    await logStoreAction(access.admin, {
      store_id: storeId,
      action: "brand_settings_updated",
      details: { fields: plan.fields },
      performed_by: access.user.id,
    });

    if (store.subdomain) {
      try {
        revalidatePath(`/store/${store.subdomain}`, "layout");
      } catch {
        // Safe outside a Next.js request (unit tests)
      }
    }

    return NextResponse.json({ success: true, fields: plan.fields });
  } catch (err) {
    console.error("[dashboard/brand PUT]", err);
    return NextResponse.json({ error: "Could not save your brand settings. Please try again." }, { status: 500 });
  }
}
