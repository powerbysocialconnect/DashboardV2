import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import {
  deleteStoreMenu,
  replaceStoreMenuAtomic,
  validateMenuLocation,
} from "@/lib/menus/menuService";

/**
 * PUT /api/dashboard/stores/[id]/menus/[menuId]
 * Atomically replaces menu title, location, and 2-level items tree in one Postgres transaction.
 */
export async function PUT(
  request: NextRequest,
  props: { params: Promise<{ id: string; menuId: string }> }
) {
  const { id: storeId, menuId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Menus", detail: "Edited a menu" });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json();
    if (!Array.isArray(body?.items)) {
      return NextResponse.json(
        { error: "items array is required." },
        { status: 400 }
      );
    }

    const location =
      body?.location !== undefined ? validateMenuLocation(body.location) : undefined;
    if (body?.location !== undefined && !location) {
      return NextResponse.json({ error: "Invalid menu location." }, { status: 400 });
    }

    const res = await replaceStoreMenuAtomic(access.admin, {
      storeId,
      menuId,
      title: typeof body?.title === "string" ? body.title : undefined,
      location: location ?? undefined,
      items: body.items,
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

    return access.logSaved(NextResponse.json({ success: true, result: res.result }));
  } catch (err: unknown) {
    console.error("[dashboard/menus PUT]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to save menu" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/dashboard/stores/[id]/menus/[menuId]
 * Returns 400 for header/footer menus; deletes custom menus and returns 200.
 */
export async function DELETE(
  _request: NextRequest,
  props: { params: Promise<{ id: string; menuId: string }> }
) {
  const { id: storeId, menuId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Menus", detail: "Deleted a menu" });
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const res = await deleteStoreMenu(access.admin, { storeId, menuId });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    if (access.store.subdomain) {
      revalidatePath(`/store/${access.store.subdomain}`, "layout");
    }

    return access.logSaved(NextResponse.json({ success: true }));
  } catch (err: unknown) {
    console.error("[dashboard/menus DELETE]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to delete menu" },
      { status: 500 }
    );
  }
}
