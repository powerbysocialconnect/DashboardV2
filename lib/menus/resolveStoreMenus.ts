import type { SupabaseClient } from "@supabase/supabase-js";
import { isSafeLinkUrl } from "@/lib/themes/linkValue";
import type {
  MenuLinkType,
  MenuLocation,
  MenuUsageMap,
  ResolvedStoreMenus,
  StoreMenu,
  StoreMenuItem,
} from "./types";

export interface RawMenuRow {
  id: string;
  store_id: string;
  handle: string;
  title: string;
  location: MenuLocation;
}

export interface RawMenuItemRow {
  id: string;
  menu_id: string;
  parent_id: string | null;
  label: string;
  link_type: MenuLinkType;
  target_id: string | null;
  target_url: string | null;
  open_in_new_tab: boolean;
  position: number;
}

export interface MenuTargetLookup {
  pages: Map<string, { slug: string; is_published: boolean }>;
  categories: Map<string, { slug?: string | null; active: boolean }>;
  products: Map<string, { handle?: string | null; status?: string | null; visibility?: string | null; active?: boolean | null }>;
}

/**
 * Pure tree resolver shared by both storefront (omitMissing=true) and dashboard (omitMissing=false).
 * Storefront omits any item pointing to a deleted/unpublished/hidden/inactive target so no link
 * ever goes nowhere.
 */
export function buildResolvedMenuItems(
  rows: RawMenuItemRow[],
  lookup: MenuTargetLookup,
  opts: { omitMissing: boolean }
): StoreMenuItem[] {
  const resolveSingle = (row: RawMenuItemRow): StoreMenuItem | null => {
    let resolvedHref = "";
    let targetMissing = false;
    let missingReason: string | undefined;

    if (row.link_type === "page") {
      const page = row.target_id ? lookup.pages.get(row.target_id) : undefined;
      if (page && page.is_published && page.slug) {
        resolvedHref = `/pages/${page.slug}`;
      } else {
        targetMissing = true;
        missingReason = "Page missing";
      }
    } else if (row.link_type === "category") {
      const cat = row.target_id ? lookup.categories.get(row.target_id) : undefined;
      if (cat && cat.active && cat.slug) {
        resolvedHref = `/collections/${cat.slug}`;
      } else {
        targetMissing = true;
        missingReason = "Category missing";
      }
    } else if (row.link_type === "product") {
      const prod = row.target_id ? lookup.products.get(row.target_id) : undefined;
      const isLive =
        prod &&
        (prod.status ? prod.status === "active" : prod.active !== false) &&
        prod.visibility !== "hidden";
      if (isLive) {
        resolvedHref = `/product/${prod.handle || row.target_id}`;
      } else {
        targetMissing = true;
        missingReason = "Product missing";
      }
    } else {
      const candidate = (row.target_url || "").trim();
      if (candidate && isSafeLinkUrl(candidate)) {
        resolvedHref = candidate;
      } else {
        targetMissing = true;
        missingReason = "Invalid link";
      }
    }

    if (opts.omitMissing && targetMissing) {
      return null;
    }

    return {
      id: row.id,
      menuId: row.menu_id,
      parentId: row.parent_id,
      label: row.label,
      linkType: row.link_type,
      targetId: row.target_id,
      targetUrl: row.target_url,
      resolvedHref,
      ...(targetMissing ? { targetMissing: true, missingReason } : {}),
      openInNewTab: Boolean(row.open_in_new_tab),
      position: row.position ?? 0,
    };
  };

  const sorted = [...rows].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const topRows = sorted.filter((r) => !r.parent_id);
  const childrenByParent = new Map<string, RawMenuItemRow[]>();

  for (const row of sorted) {
    if (!row.parent_id) continue;
    const list = childrenByParent.get(row.parent_id) ?? [];
    list.push(row);
    childrenByParent.set(row.parent_id, list);
  }

  const result: StoreMenuItem[] = [];
  for (const top of topRows) {
    const resolvedChildren: StoreMenuItem[] = [];
    for (const childRow of childrenByParent.get(top.id) ?? []) {
      const child = resolveSingle(childRow);
      if (child) resolvedChildren.push(child);
    }

    const resolvedTop = resolveSingle(top);
    if (!resolvedTop) {
      // If a parent's own link is missing on storefront, omit it unless it has valid dropdown children
      if (opts.omitMissing && resolvedChildren.length === 0) {
        continue;
      }
      if (opts.omitMissing && resolvedChildren.length > 0) {
        result.push({
          id: top.id,
          menuId: top.menu_id,
          parentId: null,
          label: top.label,
          linkType: "custom",
          targetId: null,
          targetUrl: null,
          resolvedHref: resolvedChildren[0].resolvedHref,
          openInNewTab: false,
          position: top.position ?? 0,
          children: resolvedChildren,
        });
      }
      continue;
    }

    result.push({
      ...resolvedTop,
      ...(resolvedChildren.length > 0 ? { children: resolvedChildren } : {}),
    });
  }

  return result;
}

async function loadTargetLookup(
  client: SupabaseClient,
  storeId: string
): Promise<MenuTargetLookup> {
  const [{ data: pages }, { data: categories }, { data: products }] = await Promise.all([
    client
      .from("store_pages")
      .select("id, slug, is_published")
      .eq("store_id", storeId),
    client
      .from("categories")
      .select("id, slug, active")
      .eq("store_id", storeId),
    client
      .from("products")
      .select("id, handle, status, visibility, active")
      .eq("store_id", storeId),
  ]);

  return {
    pages: new Map(
      (pages ?? []).map((p: { id: string; slug: string; is_published: boolean }) => [
        p.id,
        { slug: p.slug, is_published: Boolean(p.is_published) },
      ])
    ),
    categories: new Map(
      (categories ?? []).map((c: { id: string; slug?: string | null; active?: boolean | null }) => [
        c.id,
        { slug: c.slug?.trim() || null, active: c.active !== false },
      ])
    ),
    products: new Map(
      (products ?? []).map(
        (p: {
          id: string;
          handle?: string | null;
          status?: string | null;
          visibility?: string | null;
          active?: boolean | null;
        }) => [
          p.id,
          {
            handle: p.handle ?? null,
            status: p.status ?? null,
            visibility: p.visibility ?? null,
            active: p.active ?? null,
          },
        ]
      )
    ),
  };
}

/**
 * Loads menus for the live storefront. Omits dead/unpublished/hidden links,
 * and falls back seamlessly to published store_pages.show_in_header/footer
 * when a store has no store_menus rows yet (or before the migration is applied).
 */
export async function loadResolvedStoreMenus(
  client: SupabaseClient,
  storeId: string
): Promise<ResolvedStoreMenus> {
  const { data: menuRows, error: menuErr } = await client
    .from("store_menus")
    .select("id, store_id, handle, title, location")
    .eq("store_id", storeId)
    .order("created_at", { ascending: true });

  if (!menuErr && menuRows && menuRows.length > 0) {
    const typedMenus = menuRows as RawMenuRow[];
    const menuIds = typedMenus.map((m) => m.id);
    const [{ data: itemRows }, lookup] = await Promise.all([
      client
        .from("store_menu_items")
        .select("id, menu_id, parent_id, label, link_type, target_id, target_url, open_in_new_tab, position")
        .in("menu_id", menuIds)
        .order("position", { ascending: true }),
      loadTargetLookup(client, storeId),
    ]);

    const itemsByMenu = new Map<string, RawMenuItemRow[]>();
    for (const row of (itemRows ?? []) as RawMenuItemRow[]) {
      const list = itemsByMenu.get(row.menu_id) ?? [];
      list.push(row);
      itemsByMenu.set(row.menu_id, list);
    }

    const resolvedMenus: StoreMenu[] = typedMenus.map((m) => ({
      id: m.id,
      storeId: m.store_id,
      handle: m.handle,
      title: m.title,
      location: m.location,
      items: buildResolvedMenuItems(itemsByMenu.get(m.id) ?? [], lookup, { omitMissing: true }),
    }));

    const headerMenu = resolvedMenus.find((m) => m.location === "header");
    const footerMenus = resolvedMenus.filter((m) => m.location === "footer");

    // A place that has no menu row yet keeps showing what the page flags show today,
    // so creating only one menu never blanks the other place.
    const legacy = !headerMenu || footerMenus.length === 0 ? await loadLegacyPageMenus(client, storeId) : null;

    return {
      header: headerMenu ? headerMenu.items : legacy?.header ?? [],
      footer: footerMenus.length > 0 ? footerMenus : legacy?.footer ?? [],
      source: "menus",
    };
  }

  const legacy = await loadLegacyPageMenus(client, storeId);
  return { header: legacy.header, footer: legacy.footer, source: "pages_fallback" };
}

export interface LegacyFlaggedPage {
  id: string;
  title: string;
  slug: string;
  show_in_header: boolean;
  show_in_footer: boolean;
  nav_order: number;
  footer_order: number;
}

/** The pages the store shows today in the header or footer from the old flags: published only, in their saved order. */
export function pickLegacyPages(pages: LegacyFlaggedPage[], location: "header" | "footer"): LegacyFlaggedPage[] {
  const flag = location === "header" ? "show_in_header" : "show_in_footer";
  const order = location === "header" ? "nav_order" : "footer_order";
  return pages.filter((p) => p[flag]).sort((a, b) => (a[order] ?? 0) - (b[order] ?? 0));
}

/** Published pages with their old flags. */
export async function loadLegacyFlaggedPages(client: SupabaseClient, storeId: string): Promise<LegacyFlaggedPage[]> {
  const { data } = await client
    .from("store_pages")
    .select("id, title, slug, show_in_header, show_in_footer, nav_order, footer_order")
    .eq("store_id", storeId)
    .eq("is_published", true);
  return (data ?? []) as LegacyFlaggedPage[];
}

/** What the store shows from the old page flags (show_in_header / show_in_footer), published pages only. */
async function loadLegacyPageMenus(
  client: SupabaseClient,
  storeId: string
): Promise<{ header: StoreMenuItem[]; footer: StoreMenu[] }> {
  const safePages = await loadLegacyFlaggedPages(client, storeId);

  const header: StoreMenuItem[] = pickLegacyPages(safePages, "header")
    .map((p, idx) => ({
      id: `page-header-${p.id}`,
      menuId: "fallback-header",
      parentId: null,
      label: p.title,
      linkType: "page",
      targetId: p.id,
      targetUrl: null,
      resolvedHref: `/pages/${p.slug}`,
      openInNewTab: false,
      position: idx,
    }));

  const footerItems: StoreMenuItem[] = pickLegacyPages(safePages, "footer")
    .map((p, idx) => ({
      id: `page-footer-${p.id}`,
      menuId: "fallback-footer",
      parentId: null,
      label: p.title,
      linkType: "page",
      targetId: p.id,
      targetUrl: null,
      resolvedHref: `/pages/${p.slug}`,
      openInNewTab: false,
      position: idx,
    }));

  return {
    header,
    footer:
      footerItems.length > 0
        ? [
            {
              id: "fallback-footer",
              storeId,
              handle: "footer",
              title: "Footer menu",
              location: "footer",
              items: footerItems,
            },
          ]
        : [],
  };
}

/**
 * Loads all menus for the dashboard (strictly read-only, keeps missing targets visible
 * with targetMissing=true so owners can spot and fix broken links).
 */
export async function loadDashboardStoreMenus(
  client: SupabaseClient,
  storeId: string
): Promise<StoreMenu[]> {
  const { data: menuRows, error: menuErr } = await client
    .from("store_menus")
    .select("id, store_id, handle, title, location")
    .eq("store_id", storeId)
    .order("created_at", { ascending: true });

  if (menuErr || !menuRows || menuRows.length === 0) {
    return [];
  }

  const typedMenus = menuRows as RawMenuRow[];
  const menuIds = typedMenus.map((m) => m.id);

  const [{ data: itemRows }, lookup] = await Promise.all([
    client
      .from("store_menu_items")
      .select("id, menu_id, parent_id, label, link_type, target_id, target_url, open_in_new_tab, position")
      .in("menu_id", menuIds)
      .order("position", { ascending: true }),
    loadTargetLookup(client, storeId),
  ]);

  const itemsByMenu = new Map<string, RawMenuItemRow[]>();
  for (const row of (itemRows ?? []) as RawMenuItemRow[]) {
    const list = itemsByMenu.get(row.menu_id) ?? [];
    list.push(row);
    itemsByMenu.set(row.menu_id, list);
  }

  return typedMenus.map((m) => ({
    id: m.id,
    storeId: m.store_id,
    handle: m.handle,
    title: m.title,
    location: m.location,
    items: buildResolvedMenuItems(itemsByMenu.get(m.id) ?? [], lookup, { omitMissing: false }),
  }));
}

/**
 * Returns which menus reference each pageId / categoryId for "Used in" dashboard badges.
 */
export async function loadMenuUsageMap(
  client: SupabaseClient,
  storeId: string
): Promise<MenuUsageMap> {
  const usage: MenuUsageMap = { pages: {}, categories: {} };
  const { data: menus } = await client
    .from("store_menus")
    .select("id, title")
    .eq("store_id", storeId);

  if (!menus || menus.length === 0) return usage;

  const titleById = new Map<string, string>(
    menus.map((m: { id: string; title: string }) => [m.id, m.title])
  );
  const { data: items } = await client
    .from("store_menu_items")
    .select("menu_id, link_type, target_id")
    .in("menu_id", Array.from(titleById.keys()))
    .in("link_type", ["page", "category"]);

  for (const item of (items ?? []) as Array<{
    menu_id: string;
    link_type: "page" | "category";
    target_id: string | null;
  }>) {
    if (!item.target_id) continue;
    const menuTitle = titleById.get(item.menu_id);
    if (!menuTitle) continue;
    const bucket = item.link_type === "page" ? usage.pages : usage.categories;
    const list = bucket[item.target_id] ?? [];
    if (!list.includes(menuTitle)) list.push(menuTitle);
    bucket[item.target_id] = list;
  }

  return usage;
}
