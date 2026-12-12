/**
 * Menu helpers for the owner dashboard.
 *
 * The menus API (store_menus / store_menu_items) is owned by Vera, see
 * docs/EDITOR_CONTRACTS.md section 3. Until it ships on a branch, every call here
 * falls back to the older page flags (show_in_header / show_in_footer), which the
 * storefront still honours when a store has no menus yet.
 */

export type MenuPlace = "header" | "footer";

export interface MenuItemLite {
  id: string;
  parentId: string | null;
  label: string;
  linkType: "page" | "category" | "product" | "custom";
  targetId: string | null;
  children?: MenuItemLite[];
}

export interface MenuLite {
  id: string;
  title: string;
  location: "header" | "footer" | "custom";
  items: MenuItemLite[];
}

export async function fetchMenus(storeId: string): Promise<MenuLite[] | null> {
  try {
    const res = await fetch(`/api/dashboard/stores/${storeId}/menus`);
    if (!res.ok) return null;
    const json = await res.json();
    return Array.isArray(json?.menus) ? (json.menus as MenuLite[]) : null;
  } catch {
    return null;
  }
}

function walk(items: MenuItemLite[], fn: (i: MenuItemLite) => void) {
  for (const item of items) {
    fn(item);
    if (item.children?.length) walk(item.children, fn);
  }
}

/** Where a page or category is used: ["Header menu", "Footer menu"]. */
export function menuUsage(menus: MenuLite[], linkType: "page" | "category", targetId: string): string[] {
  const out: string[] = [];
  for (const menu of menus) {
    let found = false;
    walk(menu.items || [], (i) => {
      if (i.linkType === linkType && i.targetId === targetId) found = true;
    });
    if (found) out.push(menu.location === "header" ? "Header menu" : menu.location === "footer" ? "Footer menu" : menu.title);
  }
  return out;
}

/** Usage for one page, with the old flags as a fallback when there are no menus yet. */
export function pageUsage(
  menus: MenuLite[] | null,
  page: { id: string; show_in_header?: boolean; show_in_footer?: boolean }
): string[] {
  if (menus && menus.length > 0) return menuUsage(menus, "page", page.id);
  const out: string[] = [];
  if (page.show_in_header) out.push("Header menu");
  if (page.show_in_footer) out.push("Footer menu");
  return out;
}

/**
 * Put a page in the header or footer menu. Uses the menus API when it exists,
 * otherwise sets the page flag so the storefront shows it the old way.
 */
export async function addPageToMenu(
  storeId: string,
  place: MenuPlace,
  page: { id: string; title: string }
): Promise<{ ok: boolean; via: "menus" | "flags"; error?: string }> {
  const menus = await fetchMenus(storeId);
  const menu = menus?.find((m) => m.location === place);
  if (menu) {
    const res = await fetch(`/api/dashboard/stores/${storeId}/menus/${menu.id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: page.title, linkType: "page", targetId: page.id }),
    });
    if (res.ok) return { ok: true, via: "menus" };
    const json = await res.json().catch(() => ({}));
    return { ok: false, via: "menus", error: json?.error || "Could not add it to the menu." };
  }
  const res = await fetch(`/api/dashboard/stores/${storeId}/pages/${page.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(place === "header" ? { show_in_header: true } : { show_in_footer: true }),
  });
  if (res.ok) return { ok: true, via: "flags" };
  const json = await res.json().catch(() => ({}));
  return { ok: false, via: "flags", error: json?.error || "Could not add it to the menu." };
}
