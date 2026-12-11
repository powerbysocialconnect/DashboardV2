import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { lookupPickerProducts } from "@/lib/themes/productPickerSearch";

/**
 * GET /api/dashboard/stores/[id]/theme-config/products?q=&ids=&categoryId=
 * Owner (or admin) searches the store's active products for the theme editor picker,
 * or fetches specific products by id (comma list).
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const sp = request.nextUrl.searchParams;
    const products = await lookupPickerProducts(access.admin, storeId, {
      q: sp.get("q") ?? undefined,
      ids: sp.get("ids") ?? undefined,
      categoryId: sp.get("categoryId") ?? undefined,
    });

    return NextResponse.json({ products }, { headers: { "Cache-Control": "no-store" } });
  } catch (err: unknown) {
    console.error("[dashboard/theme-config/products GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}
