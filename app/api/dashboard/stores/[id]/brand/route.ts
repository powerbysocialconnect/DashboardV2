import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isStallStore } from "@/lib/stalls/plans";
import {
  doesSetupRequestAllowStyling,
  STALL_SETUP_STYLING_LOCKED_ERROR,
} from "@/lib/stalls/setupService";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { getThemeByCode } from "@/lib/themes/registry";
import { themeHasFooter } from "@/lib/themes/merchantBrandingSchema";
import {
  CHECKOUT_PAGE_PLAN_NEEDED,
  planAllowsCheckoutPage,
  planBrandUpdate,
  readBrowserIcon,
  readPricesIncludeVat,
  readUseCheckoutPage,
} from "@/lib/stores/brandSettings";
import { socialRows } from "@/lib/social/links";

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
      .select("id, name, subdomain, logo_url, branding, social_links, current_plan_name")
      .eq("id", storeId)
      .maybeSingle(),
    admin.from("store_theme_configs").select("theme_code").eq("store_id", storeId).maybeSingle(),
  ]);
  return { store, themeCode: (themeConfig?.theme_code as string | undefined) || "core" };
}

export async function GET(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const { id: storeId } = await props.params;
    const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (
      isStallStore(access.store) &&
      access.store.owner_id !== access.user.id && !access.isCoOwner &&
      !doesSetupRequestAllowStyling(access.setupRequest)
    ) {
      return NextResponse.json(
        { error: STALL_SETUP_STYLING_LOCKED_ERROR, code: "STALL_SETUP_STYLING_LOCKED" },
        { status: 403 }
      );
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
      checkoutPageAvailable: planAllowsCheckoutPage(store.current_plan_name),
      checkoutPagePlanNeeded: CHECKOUT_PAGE_PLAN_NEEDED,
      // What is saved. The storefront only uses it while the plan still includes the option.
      useCheckoutPage: readUseCheckoutPage(store.branding) && planAllowsCheckoutPage(store.current_plan_name),
      socialRows: socialRows(store.social_links),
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
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Brand", detail: "Saved brand details" }, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    if (
      isStallStore(access.store) &&
      access.store.owner_id !== access.user.id && !access.isCoOwner &&
      !doesSetupRequestAllowStyling(access.setupRequest)
    ) {
      return NextResponse.json(
        { error: STALL_SETUP_STYLING_LOCKED_ERROR, code: "STALL_SETUP_STYLING_LOCKED" },
        { status: 403 }
      );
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
    if (!plan.ok) return NextResponse.json({ error: plan.error }, { status: plan.status ?? 400 });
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

    return access.logSaved(NextResponse.json({ success: true, fields: plan.fields }));
  } catch (err) {
    console.error("[dashboard/brand PUT]", err);
    return NextResponse.json({ error: "Could not save your brand settings. Please try again." }, { status: 500 });
  }
}
