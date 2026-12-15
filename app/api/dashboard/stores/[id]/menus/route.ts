import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import { loadDashboardStoreMenus } from "@/lib/menus/resolveStoreMenus";
import { createStoreMenu, validateMenuLocation } from "@/lib/menus/menuService";
import { loadSeedItems, seedMenuFromPageFlags } from "@/lib/menus/seedFromPageFlags";
import { loadLiveLinkContext } from "@/lib/menus/liveLinkContext";
import { markDeadLinks } from "@/lib/menus/deadLinks";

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

    const rawMenus = await loadDashboardStoreMenus(access.admin, storeId);
    // Saved links that lead nowhere right now (sale ended, home section hidden) get a plain note.
    const liveCtx = rawMenus.length > 0 ? await loadLiveLinkContext(access.admin, storeId) : { anchors: null, hasSale: null };
    const menus = rawMenus.map((m) => ({ ...m, items: markDeadLinks(m.items, liveCtx) }));

    // Places with no menu yet that already show links on the store (from page settings or the theme),
    // so the Menus page can offer to bring them in instead of saying there is nothing.
    const suggestions: { header: string[]; footer: string[] } = { header: [], footer: [] };
    for (const place of ["header", "footer"] as const) {
      if (menus.some((m) => m.location === place)) continue;
      try {
        suggestions[place] = (await loadSeedItems(access.admin, storeId, place)).map((i) => i.label);
      } catch {
        suggestions[place] = [];
      }
    }
    return NextResponse.json({ menus, suggestions });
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
    const access = await assertStoreOwnerOrAdmin(storeId, { area: "Menus", detail: "Created a menu" });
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

    // Start a new Header/Footer menu with what the store already shows there. If that fails,
    // take the new menu back out so the store keeps showing exactly what it showed before.
    try {
      await seedMenuFromPageFlags(access.admin, { storeId, menuId: res.menu.id, location: res.menu.location });
    } catch (seedErr) {
      console.error("[dashboard/menus POST seed]", seedErr);
      if (res.created) {
        await access.admin.from("store_menus").delete().eq("id", res.menu.id).eq("store_id", storeId);
      }
      return NextResponse.json(
        { error: "We could not set up this menu, so nothing on your store was changed. Please try again." },
        { status: 500 }
      );
    }

    return access.logSaved(NextResponse.json({ success: true, menu: res.menu }, { status: 201 }));
  } catch (err: unknown) {
    console.error("[dashboard/menus POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to create menu" },
      { status: 500 }
    );
  }
}
