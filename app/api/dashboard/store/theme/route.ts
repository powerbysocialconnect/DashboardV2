import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { getThemeByCode } from "@/lib/themes/registry";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { getPlan } from "@/lib/billing/plans";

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
      .select("id, owner_id, subdomain")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    if (themeDef.minPlan) {
      const { data: ownerProfile } = await adminClient
        .from("profiles")
        .select("subscription_plan")
        .eq("id", store.owner_id)
        .maybeSingle();

      const entitlements = await getStoreEntitlements(
        adminClient,
        store.id,
        ownerProfile?.subscription_plan
      );
      const planFeatures = getPlan(entitlements.planSlug);

      if (!planFeatures.features?.premiumThemes) {
        return NextResponse.json(
          {
            error: `The ${themeDef.name} theme requires ${themeDef.minPlan} or higher.`,
            requiresUpgrade: true,
            requiredPlan: themeDef.minPlan,
          },
          { status: 403 }
        );
      }
    }

    const { error: upsertError } = await adminClient
      .from("store_theme_configs")
      .upsert(
        {
          store_id: store.id,
          theme_code: themeDef.code,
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
      revalidatePath(`/store/${store.subdomain}`);
    }

    return NextResponse.json({
      themeCode: themeDef.code,
      subdomain: store.subdomain,
    });
  } catch {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
