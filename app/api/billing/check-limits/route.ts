import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { checkProductLimit } from "@/lib/billing/enforcement";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const storeId = request.nextUrl.searchParams.get("storeId");
    if (!storeId) {
      return NextResponse.json(
        { error: "storeId is required" },
        { status: 400 }
      );
    }

    // Verify ownership
    const { data: store } = await supabase
      .from("stores")
      .select("id, owner_id, current_plan_name")
      .eq("id", storeId)
      .single();

    if (!store) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (store.owner_id !== user.id) {
      // Platform admins editing a client's store see the same limits (read only).
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .maybeSingle();
      if (!profile?.is_admin) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const productLimit = await checkProductLimit(
      supabase,
      storeId,
      store.current_plan_name
    );

    return NextResponse.json({
      products: productLimit,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
