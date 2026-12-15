import type { StoreMenuItem, StoreMenuItemInput } from "@/lib/menus/types";
import { itemsToPayload, removePageFromDraft, toDraft } from "@/lib/dashboard/menuDraft";

/**
 * Menu helpers for the owner dashboard.
 *
 * The menus API (store_menus / store_menu_items) is owned by Vera, see
 * docs/EDITOR_CONTRACTS.md section 3.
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

/** True when the page is already a link (top level or dropdown) in the menu. */
export function menuHasPage(items: MenuItemLite[], pageId: string): boolean {
  let found = false;
  walk(items ?? [], (i) => {
    if (i.linkType === "page" && i.targetId === pageId) found = true;
  });
  return found;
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
 * Put a page in the header or footer menu, so it shows on the Menus page and on the store.
 *
 * With no menu yet, a real one is created first. The server starts it with everything the store
 * already shows in that place (flagged pages, theme links), so nothing disappears. If that fails
 * nothing on the store has changed and the owner gets a plain error. Adding a page that is
 * already in the menu does nothing.
 */
export async function addPageToMenu(
  storeId: string,
  place: MenuPlace,
  page: { id: string; title: string }
): Promise<{ ok: boolean; via: "menus"; already?: boolean; error?: string }> {
  const couldNot = "We could not add it to the menu, and nothing on your store was changed. Please try again.";
  const readError = async (res: Response) => ((await res.json().catch(() => ({})))?.error as string | undefined) || couldNot;

  let menus = await fetchMenus(storeId);
  if (!menus) return { ok: false, via: "menus", error: couldNot };

  let menu = menus.find((m) => m.location === place);
  if (!menu) {
    let created: Response;
    try {
      created = await fetch(`/api/dashboard/stores/${storeId}/menus`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: place === "header" ? "Header menu" : "Footer menu", location: place }),
      });
    } catch {
      return { ok: false, via: "menus", error: couldNot };
    }
    if (!created.ok) return { ok: false, via: "menus", error: await readError(created) };
    const json = await created.json().catch(() => ({}));
    // Read it back: the new menu may already hold this page (it was flagged before).
    menus = (await fetchMenus(storeId)) ?? [];
    menu = menus.find((m) => m.id === json?.menu?.id) ?? menus.find((m) => m.location === place);
    if (!menu) return { ok: false, via: "menus", error: couldNot };
  }

  if (menuHasPage(menu.items ?? [], page.id)) return { ok: true, via: "menus", already: true };

  try {
    const res = await fetch(`/api/dashboard/stores/${storeId}/menus/${menu.id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: page.title, linkType: "page", targetId: page.id }),
    });
    if (res.ok) return { ok: true, via: "menus" };
    return { ok: false, via: "menus", error: await readError(res) };
  } catch {
    return { ok: false, via: "menus", error: couldNot };
  }
}

export interface MenuCleanupStep {
  menuId: string;
  title: string;
  location: "header" | "footer" | "custom";
  items: StoreMenuItemInput[];
}

/**
 * Work out, before a page is deleted, how each menu looks without its links. Nothing is changed
 * here. Returns null when the menus could not be read (the caller then says so honestly).
 */
export async function planMenuCleanup(storeId: string, pageId: string): Promise<MenuCleanupStep[] | null> {
  const menus = await fetchMenus(storeId);
  if (!menus) return null;
  const steps: MenuCleanupStep[] = [];
  for (const menu of menus) {
    const draft = toDraft((menu.items ?? []) as unknown as StoreMenuItem[]);
    const { items, removed } = removePageFromDraft(draft, pageId);
    if (removed > 0) steps.push({ menuId: menu.id, title: menu.title, location: menu.location, items: itemsToPayload(items) });
  }
  return steps;
}

/** Save each planned menu through the existing menu update (PUT replaces the whole list). */
export async function applyMenuCleanup(storeId: string, steps: MenuCleanupStep[]): Promise<{ ok: boolean; error?: string }> {
  for (const step of steps) {
    try {
      const res = await fetch(`/api/dashboard/stores/${storeId}/menus/${step.menuId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: step.title, location: step.location, items: step.items }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        return { ok: false, error: (json as { error?: string })?.error || `We could not update the ${step.title}.` };
      }
    } catch {
      return { ok: false, error: `We could not reach the server to update the ${step.title}.` };
    }
  }
  return { ok: true };
}
