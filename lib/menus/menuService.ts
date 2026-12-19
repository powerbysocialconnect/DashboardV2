import type { SupabaseClient } from "@supabase/supabase-js";
import { isSafeLinkUrl } from "@/lib/themes/linkValue";
import type { MenuLinkType, MenuLocation, StoreMenuItemInput } from "./types";

const HANDLE_RE = /^[a-z0-9]+([_-][a-z0-9]+)*$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_LOCATIONS = new Set<MenuLocation>(["header", "footer", "custom"]);
const VALID_LINK_TYPES = new Set<MenuLinkType>(["page", "category", "product", "custom"]);

export interface MenuValidationResult {
  ok: true;
  items: NormalizedMenuItemInput[];
}

export interface MenuValidationError {
  ok: false;
  error: string;
}

export interface NormalizedMenuItemInput {
  label: string;
  link_type: MenuLinkType;
  target_id: string | null;
  target_url: string | null;
  open_in_new_tab: boolean;
  children?: NormalizedMenuItemInput[];
}

export function slugifyMenuHandle(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || "menu";
}

export function validateMenuLocation(raw: unknown): MenuLocation | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim() as MenuLocation;
  return VALID_LOCATIONS.has(trimmed) ? trimmed : null;
}

export function validateMenuItem(
  raw: unknown,
  depth = 1
): { ok: true; item: NormalizedMenuItemInput } | MenuValidationError {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Each menu item must be an object." };
  }
  const obj = raw as Record<string, unknown>;
  const label = typeof obj.label === "string" ? obj.label.trim() : "";
  if (label.length < 1 || label.length > 80) {
    return { ok: false, error: "Menu item label must be between 1 and 80 characters." };
  }

  const linkTypeRaw = (obj.linkType ?? obj.link_type) as string;
  if (!VALID_LINK_TYPES.has(linkTypeRaw as MenuLinkType)) {
    return { ok: false, error: `Invalid link type: ${String(linkTypeRaw)}` };
  }
  const link_type = linkTypeRaw as MenuLinkType;

  const targetIdRaw = obj.targetId ?? obj.target_id;
  const targetUrlRaw = obj.targetUrl ?? obj.target_url;
  const open_in_new_tab = Boolean(obj.openInNewTab ?? obj.open_in_new_tab);

  let target_id: string | null = null;
  let target_url: string | null = null;

  if (link_type === "custom") {
    const url = typeof targetUrlRaw === "string" ? targetUrlRaw.trim() : "";
    if (!url || !isSafeLinkUrl(url)) {
      return {
        ok: false,
        error: `Invalid custom web address for "${label}". Use a relative path (/...) or https:// link.`,
      };
    }
    target_url = url;
  } else {
    const tid = typeof targetIdRaw === "string" ? targetIdRaw.trim() : "";
    if (!UUID_RE.test(tid)) {
      return { ok: false, error: `Missing valid target for "${label}".` };
    }
    target_id = tid;
  }

  let children: NormalizedMenuItemInput[] | undefined;
  if (Array.isArray(obj.children) && obj.children.length > 0) {
    if (depth >= 2) {
      return { ok: false, error: "Menu dropdowns support at most 2 levels." };
    }
    children = [];
    for (const childRaw of obj.children) {
      const res = validateMenuItem(childRaw, depth + 1);
      if (!res.ok) return res;
      children.push(res.item);
    }
  }

  return {
    ok: true,
    item: {
      label,
      link_type,
      target_id,
      target_url,
      open_in_new_tab,
      ...(children ? { children } : {}),
    },
  };
}

export function validateMenuItemsTree(rawItems: unknown): MenuValidationResult | MenuValidationError {
  if (!Array.isArray(rawItems)) {
    return { ok: false, error: "items must be an array." };
  }
  if (rawItems.length > 50) {
    return { ok: false, error: "A menu can have at most 50 top-level items." };
  }
  const items: NormalizedMenuItemInput[] = [];
  for (const raw of rawItems) {
    const res = validateMenuItem(raw, 1);
    if (!res.ok) return res;
    items.push(res.item);
  }
  return { ok: true, items };
}

export async function createStoreMenu(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    title: string;
    handle?: string;
    location?: MenuLocation;
  }
) {
  const title = opts.title.trim();
  if (title.length < 1 || title.length > 80) {
    return { ok: false as const, status: 400, error: "Menu title must be 1 to 80 characters." };
  }

  const location = opts.location ?? "custom";
  if (!VALID_LOCATIONS.has(location)) {
    return { ok: false as const, status: 400, error: "Invalid menu location." };
  }

  const handle = opts.handle ? slugifyMenuHandle(opts.handle) : slugifyMenuHandle(title);
  if (!HANDLE_RE.test(handle)) {
    return { ok: false as const, status: 400, error: "Invalid menu handle." };
  }

  // Upsert-safe for default handles ("header" / "footer") so concurrent first-creates never race
  if (handle === "header" || handle === "footer") {
    const { data: existing } = await admin
      .from("store_menus")
      .select("id, store_id, handle, title, location")
      .eq("store_id", opts.storeId)
      .eq("handle", handle)
      .maybeSingle();

    if (existing) {
      return { ok: true as const, menu: existing, created: false as const };
    }
  }

  const { data, error } = await admin
    .from("store_menus")
    .insert({
      store_id: opts.storeId,
      handle,
      title,
      location,
    })
    .select("id, store_id, handle, title, location")
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return {
      ok: false as const,
      status,
      error: error.code === "23505" ? "A menu with that name already exists." : error.message,
    };
  }

  return { ok: true as const, menu: data, created: true as const };
}

export async function replaceStoreMenuAtomic(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    menuId: string;
    title?: string;
    location?: MenuLocation;
    items: unknown;
  }
) {
  if (!Array.isArray(opts.items)) {
    return { ok: false as const, status: 400, error: "items array is required." };
  }

  const { data: existing } = await admin
    .from("store_menus")
    .select("id, store_id, handle, title, location")
    .eq("id", opts.menuId)
    .eq("store_id", opts.storeId)
    .maybeSingle();

  if (!existing) {
    return { ok: false as const, status: 404, error: "Menu not found." };
  }

  const nextTitle = typeof opts.title === "string" ? opts.title.trim() : existing.title;
  if (nextTitle.length < 1 || nextTitle.length > 80) {
    return { ok: false as const, status: 400, error: "Menu title must be 1 to 80 characters." };
  }

  const nextLocation = opts.location ?? existing.location;
  if (!VALID_LOCATIONS.has(nextLocation)) {
    return { ok: false as const, status: 400, error: "Invalid menu location." };
  }

  const validated = validateMenuItemsTree(opts.items);
  if (!validated.ok) {
    return { ok: false as const, status: 400, error: validated.error };
  }

  const { data, error } = await admin.rpc("replace_store_menu_items", {
    p_menu_id: opts.menuId,
    p_title: nextTitle,
    p_location: nextLocation,
    p_items: validated.items,
  });

  if (error) {
    const status = error.code === "22023" ? 400 : 500;
    return { ok: false as const, status, error: error.message };
  }

  return { ok: true as const, result: data };
}

export async function deleteStoreMenu(
  admin: SupabaseClient,
  opts: { storeId: string; menuId: string }
) {
  const { data: existing } = await admin
    .from("store_menus")
    .select("id, store_id, handle, location")
    .eq("id", opts.menuId)
    .eq("store_id", opts.storeId)
    .maybeSingle();

  if (!existing) {
    return { ok: false as const, status: 404, error: "Menu not found." };
  }

  if (existing.location === "header" || existing.location === "footer") {
    return {
      ok: false as const,
      status: 400,
      error: "Header and footer menus cannot be deleted. Remove their items instead.",
    };
  }

  const { error } = await admin
    .from("store_menus")
    .delete()
    .eq("id", opts.menuId)
    .eq("store_id", opts.storeId);

  if (error) {
    return { ok: false as const, status: 500, error: error.message };
  }

  return { ok: true as const };
}

export async function appendStoreMenuItem(
  admin: SupabaseClient,
  opts: { storeId: string; menuId: string; item: unknown }
) {
  const { data: existing } = await admin
    .from("store_menus")
    .select("id, store_id")
    .eq("id", opts.menuId)
    .eq("store_id", opts.storeId)
    .maybeSingle();

  if (!existing) {
    return { ok: false as const, status: 404, error: "Menu not found." };
  }

  const validated = validateMenuItem(opts.item, 1);
  if (!validated.ok) {
    return { ok: false as const, status: 400, error: validated.error };
  }

  const { data: lastRow } = await admin
    .from("store_menu_items")
    .select("position")
    .eq("menu_id", opts.menuId)
    .is("parent_id", null)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextPos = typeof lastRow?.position === "number" ? lastRow.position + 1 : 0;

  const { data, error } = await admin
    .from("store_menu_items")
    .insert({
      menu_id: opts.menuId,
      parent_id: null,
      label: validated.item.label,
      link_type: validated.item.link_type,
      target_id: validated.item.target_id,
      target_url: validated.item.target_url,
      open_in_new_tab: validated.item.open_in_new_tab,
      position: nextPos,
    })
    .select("*")
    .single();

  if (error) {
    return { ok: false as const, status: 500, error: error.message };
  }

  return { ok: true as const, item: data };
}
