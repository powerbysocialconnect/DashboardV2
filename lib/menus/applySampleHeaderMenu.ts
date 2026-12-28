import type { SupabaseClient } from "@supabase/supabase-js";
import { createStoreMenu, replaceStoreMenuAtomic, type NormalizedMenuItemInput } from "@/lib/menus/menuService";

interface SampleMenuChild {
  label: string;
  href: string;
}

interface SampleMenuItem {
  label: string;
  href: string;
  children?: SampleMenuChild[];
}

const THEME_SAMPLE_MENUS: Record<string, SampleMenuItem[]> = {
  painter: [
    {
      label: "Services",
      href: "/services",
      children: [
        { label: "Interior painting", href: "/services#interior" },
        { label: "Exterior painting", href: "/services#exterior" },
        { label: "Wallpaper & finishes", href: "/services#wallpapering" },
      ],
    },
    { label: "Projects", href: "/work" },
    { label: "About", href: "/about" },
    { label: "Blog", href: "/blog" },
    { label: "Contact", href: "/contact" },
  ],
};

function toMenuItem(
  item: SampleMenuItem | SampleMenuChild,
  pageIdBySlug: Map<string, string>,
  children?: NormalizedMenuItemInput[]
): NormalizedMenuItemInput {
  const slug = item.href.replace(/^\/+/, "").split(/[?#]/)[0];
  const hasHash = item.href.includes("#");
  const pageId = !hasHash && slug ? pageIdBySlug.get(slug) : undefined;
  return {
    label: item.label,
    link_type: pageId ? "page" : "custom",
    target_id: pageId ?? null,
    target_url: pageId ? null : item.href,
    open_in_new_tab: false,
    ...(children && children.length > 0 ? { children } : {}),
  };
}

/**
 * Seeds the theme's sample header menu (with submenu) when a store switches to a theme
 * that defines one and has no header menu items yet. Never overwrites an existing menu.
 */
export async function applySampleHeaderMenu(
  admin: SupabaseClient,
  storeId: string,
  themeCode: string
): Promise<{ seeded: boolean; count: number; error?: string }> {
  const template = THEME_SAMPLE_MENUS[(themeCode || "").toLowerCase().trim()];
  if (!template || template.length === 0) return { seeded: false, count: 0 };

  try {
    const { data: existingHeader } = await admin
      .from("store_menus")
      .select("id")
      .eq("store_id", storeId)
      .eq("location", "header")
      .maybeSingle();

    let menuId = existingHeader?.id as string | undefined;
    if (menuId) {
      const { count } = await admin
        .from("store_menu_items")
        .select("id", { count: "exact", head: true })
        .eq("menu_id", menuId);
      if ((count ?? 0) > 0) return { seeded: false, count: 0 };
    } else {
      const created = await createStoreMenu(admin, {
        storeId,
        title: "Header menu",
        location: "header",
      });
      if (!created.ok) return { seeded: false, count: 0, error: created.error };
      menuId = created.menu.id;
    }
    if (!menuId) return { seeded: false, count: 0 };

    const { data: pageRows } = await admin
      .from("pages")
      .select("id, slug")
      .eq("store_id", storeId)
      .limit(50);

    const pageIdBySlug = new Map<string, string>();
    for (const row of (pageRows ?? []) as Array<{ id: string; slug: string | null }>) {
      if (row.slug) pageIdBySlug.set(row.slug, row.id);
    }

    const items = template.map((entry) =>
      toMenuItem(
        entry,
        pageIdBySlug,
        entry.children?.map((child) => toMenuItem(child, pageIdBySlug))
      )
    );

    const saved = await replaceStoreMenuAtomic(admin, {
      storeId,
      menuId,
      items,
    });
    if (!saved.ok) return { seeded: false, count: 0, error: saved.error };
    // Mark it as sample, so the next theme switch may replace it. Any owner save clears the mark.
    const { error: markError } = await admin
      .from("store_menus")
      .update({ is_demo: true })
      .eq("id", menuId)
      .eq("store_id", storeId);
    if (markError) return { seeded: true, count: items.length, error: markError.message };
    return { seeded: true, count: items.length };
  } catch (err) {
    return { seeded: false, count: 0, error: err instanceof Error ? err.message : "Failed to seed sample menu" };
  }
}
