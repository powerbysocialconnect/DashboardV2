import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { lookupPickerProducts } from "@/lib/themes/productPickerSearch";
import { createPickerProduct } from "@/lib/themes/pickerCreate";

async function requireAdmin() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized", status: 401 } as const;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single();
  if (!profile?.is_admin) return { error: "Forbidden", status: 403 } as const;
  return { user, admin } as const;
}

/**
 * GET /api/admin/stores/[id]/theme-config/products?q=&ids=&categoryId=&includeDrafts=1
 * Admin searches a store's products for the theme editor picker, or fetches by id.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const auth = await requireAdmin();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const sp = request.nextUrl.searchParams;
    const products = await lookupPickerProducts(auth.admin, storeId, {
      q: sp.get("q") ?? undefined,
      ids: sp.get("ids") ?? undefined,
      categoryId: sp.get("categoryId") ?? undefined,
      includeDrafts: sp.get("includeDrafts") === "1",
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

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const auth = await requireAdmin();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json().catch(() => ({}));
    const result = await createPickerProduct(auth.admin, storeId, {
      name: body?.name,
      price: body?.price,
      imageUrl: body?.imageUrl,
      categoryId: body?.categoryId,
      active: body?.active,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ product: result.product }, { status: 201 });
  } catch (err: unknown) {
    console.error("[theme-config/products POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}
