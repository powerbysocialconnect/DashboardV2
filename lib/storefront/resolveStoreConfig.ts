import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Product } from "@/types/database";
import { getStoreConfig } from "@/lib/stores/getStoreConfig";

interface NavPageData {
  title: string;
  slug: string;
}

export async function resolveStorefront(supabase: SupabaseClient, storeId: string) {
  const config = await getStoreConfig(supabase, storeId);
  if (!config) return null;

  const [productsRes, categoriesRes, headerPagesRes, footerPagesRes] = await Promise.all([
    supabase
      .from("products")
      .select("*, product_categories(category_id), product_variants(id, stock, active, price, compare_at_price)")
      .eq("store_id", config.store.id)
      .eq("active", true)
      .eq("visibility", "visible")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("categories")
      .select("id, name, slug, image_url")
      .eq("store_id", config.store.id)
      .order("name"),
    supabase
      .from("store_pages")
      .select("title, slug")
      .eq("store_id", config.store.id)
      .eq("is_published", true)
      .eq("show_in_header", true)
      .order("nav_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("store_pages")
      .select("title, slug")
      .eq("store_id", config.store.id)
      .eq("is_published", true)
      .eq("show_in_footer", true)
      .order("footer_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if ([productsRes, categoriesRes, headerPagesRes, footerPagesRes].some(result => result.error)) {
    return null;
  }

  return {
    config,
    products: (productsRes.data || []) as Product[],
    categories: categoriesRes.data || [],
    headerPages: (headerPagesRes.data || []) as NavPageData[],
    footerPages: (footerPagesRes.data || []) as NavPageData[],
  };
}
