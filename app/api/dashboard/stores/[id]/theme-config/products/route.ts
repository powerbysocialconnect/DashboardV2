import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { lookupPickerProducts } from "@/lib/themes/productPickerSearch";
import { createPickerProduct } from "@/lib/themes/pickerCreate";

/**
 * GET /api/dashboard/stores/[id]/theme-config/products?q=&ids=&categoryId=&includeDrafts=1
 * Owner (or admin) searches the store's products for the theme editor picker,
 * or fetches specific products by id (comma list).
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const sp = request.nextUrl.searchParams;
    const products = await lookupPickerProducts(access.admin, storeId, {
      q: sp.get("q") ?? undefined,
      ids: sp.get("ids") ?? undefined,
      categoryId: sp.get("categoryId") ?? undefined,
      includeDrafts: sp.get("includeDrafts") === "1",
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

/**
 * POST /api/dashboard/stores/[id]/theme-config/products
 * Creates a new product for this store directly from the theme editor picker.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, {
      area: "Products",
      detail: "Created product from theme editor",
    }, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json().catch(() => ({}));
    const result = await createPickerProduct(access.admin, storeId, {
      name: body?.name,
      price: body?.price,
      imageUrl: body?.imageUrl,
      categoryId: body?.categoryId,
      active: body?.active,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return access.logSaved(
      NextResponse.json({ product: result.product }, { status: 201 })
    );
  } catch (err: unknown) {
    console.error("[dashboard/theme-config/products POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}
