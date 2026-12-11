import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { lookupPickerProducts } from "@/lib/themes/productPickerSearch";

/**
 * GET /api/admin/stores/[id]/theme-config/products?q=&ids=&categoryId=
 * Admin searches a store's active products for the theme editor picker, or fetches by id.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .single();
    if (!profile?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const sp = request.nextUrl.searchParams;
    const products = await lookupPickerProducts(admin, storeId, {
      q: sp.get("q") ?? undefined,
      ids: sp.get("ids") ?? undefined,
      categoryId: sp.get("categoryId") ?? undefined,
    });

    return NextResponse.json({ products }, { headers: { "Cache-Control": "no-store" } });
  } catch (err: unknown) {
    console.error("[theme-config/products GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}
