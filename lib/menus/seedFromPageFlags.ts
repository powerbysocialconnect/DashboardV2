import type { SupabaseClient } from "@supabase/supabase-js";
import { loadLegacyFlaggedPages, pickLegacyPages, type LegacyFlaggedPage } from "@/lib/menus/resolveStoreMenus";
import { replaceStoreMenuAtomic } from "@/lib/menus/menuService";

/** Menu items that match what the store shows today in this place. Same filter and order as the storefront fallback. */
export function seedItemsFromPages(pages: LegacyFlaggedPage[], location: "header" | "footer") {
  return pickLegacyPages(pages, location).map((p) => ({
    label: p.title,
    link_type: "page" as const,
    target_id: p.id,
    target_url: null,
    open_in_new_tab: false,
  }));
}

/**
 * A new, empty Header or Footer menu starts with what the store already shows there,
 * so creating it never makes links disappear. Does nothing when the menu already has links.
 */
export async function seedMenuFromPageFlags(
  admin: SupabaseClient,
  opts: { storeId: string; menuId: string; location: string }
): Promise<number> {
  if (opts.location !== "header" && opts.location !== "footer") return 0;
  const { count } = await admin.from("store_menu_items").select("id", { count: "exact", head: true }).eq("menu_id", opts.menuId);
  if ((count ?? 0) > 0) return 0;
  const items = seedItemsFromPages(await loadLegacyFlaggedPages(admin, opts.storeId), opts.location);
  if (items.length === 0) return 0;
  const res = await replaceStoreMenuAtomic(admin, { storeId: opts.storeId, menuId: opts.menuId, items });
  return res.ok ? items.length : 0;
}
