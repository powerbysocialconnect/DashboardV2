import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getStoreEntitlements } from "@/lib/billing/enforcement";

export async function GET(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const storeId = params.id;
    const { data: store } = await supabase
      .from("stores")
      .select("id, owner_id")
      .eq("id", storeId)
      .single();

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    if (store.owner_id !== user.id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();
      if (!profile?.is_admin) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const { data: ownerProfile } = await supabase
      .from("profiles")
      .select("subscription_plan")
      .eq("id", store.owner_id)
      .single();

    const entitlements = await getStoreEntitlements(
      supabase,
      storeId,
      ownerProfile?.subscription_plan
    );

    return NextResponse.json(entitlements);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to load entitlements";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
