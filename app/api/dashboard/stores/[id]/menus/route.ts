import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import { loadDashboardStoreMenus } from "@/lib/menus/resolveStoreMenus";
import { createStoreMenu, validateMenuLocation } from "@/lib/menus/menuService";
import { seedMenuFromPageFlags } from "@/lib/menus/seedFromPageFlags";

/**
 * GET /api/dashboard/stores/[id]/menus
 * Strictly read-only: lists all menus with nested items and missing-target flags.
 */
export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const menus = await loadDashboardStoreMenus(access.admin, storeId);
    return NextResponse.json({ menus });
  } catch (err: unknown) {
    console.error("[dashboard/menus GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to load menus" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/dashboard/stores/[id]/menus
 * Creates a menu (header, footer, or custom).
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json();
    const title = typeof body?.title === "string" ? body.title : "";
    const handle = typeof body?.handle === "string" ? body.handle : undefined;
    const location = body?.location ? validateMenuLocation(body.location) : "custom";

    if (!location) {
      return NextResponse.json({ error: "Invalid menu location." }, { status: 400 });
    }

    const res = await createStoreMenu(access.admin, {
      storeId,
      title,
      handle,
      location,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    // Start a new Header/Footer menu with what the store already shows there.
    await seedMenuFromPageFlags(access.admin, { storeId, menuId: res.menu.id, location: res.menu.location }).catch(() => 0);

    return NextResponse.json({ success: true, menu: res.menu }, { status: 201 });
  } catch (err: unknown) {
    console.error("[dashboard/menus POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to create menu" },
      { status: 500 }
    );
  }
}
