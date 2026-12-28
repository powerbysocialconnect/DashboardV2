import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import { appendStoreMenuItem } from "@/lib/menus/menuService";

/**
 * POST /api/dashboard/stores/[id]/menus/[menuId]/items
 * Quick-append a single item to a menu (e.g. "Add to Header menu?" after creating a page).
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string; menuId: string }> }
) {
  const { id: storeId, menuId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Menus", detail: "Added a menu link" });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json();
    const res = await appendStoreMenuItem(access.admin, {
      storeId,
      menuId,
      item: body,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    // Mark menu as owner-edited so theme switches never replace or delete it
    await access.admin
      .from("store_menus")
      .update({ is_demo: false })
      .eq("id", menuId)
      .eq("store_id", storeId);

    if (access.store.subdomain) {
      revalidatePath(`/store/${access.store.subdomain}`, "layout");
    }

    return access.logSaved(NextResponse.json({ success: true, item: res.item }, { status: 201 }));
  } catch (err: unknown) {
    console.error("[dashboard/menus/items POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to add menu item" },
      { status: 500 }
    );
  }
}
