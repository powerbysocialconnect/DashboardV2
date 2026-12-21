import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { createPickerCategory, lookupPickerCategories } from "@/lib/themes/pickerCreate";

/**
 * GET /api/dashboard/stores/[id]/theme-config/categories
 * Lists the store's categories with image_url, active status, and live product counts.
 */
export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, undefined, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    const categories = await lookupPickerCategories(access.admin, storeId);
    return NextResponse.json({ categories }, { headers: { "Cache-Control": "no-store" } });
  } catch (err: unknown) {
    console.error("[dashboard/theme-config/categories GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/dashboard/stores/[id]/theme-config/categories
 * Creates a new category for this store directly from the theme editor picker.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, {
      area: "Categories",
      detail: "Created category from theme editor",
    }, { allowCoOwner: true });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json().catch(() => ({}));
    const result = await createPickerCategory(access.admin, storeId, {
      name: body?.name,
      imageUrl: body?.imageUrl,
      active: body?.active,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return access.logSaved(
      NextResponse.json({ category: result.category }, { status: 201 })
    );
  } catch (err: unknown) {
    console.error("[dashboard/theme-config/categories POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}
