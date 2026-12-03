import { SupabaseClient } from "@supabase/supabase-js";
import type { Store, StoreThemeConfig, Product } from "@/types/database";
import { getStoreConfigBySubdomain, type StoreConfig } from "@/lib/stores/getStoreConfig";
import {
  getEffectiveState,
  isStorePubliclyAccessible,
  type EffectiveStoreState,
} from "@/lib/stores/storeState";

export interface NavPageData {
  title: string;
  slug: string;
}

export interface StorefrontData {
  config: StoreConfig;
  products: Product[];
  categories: { id: string; name: string; slug: string }[];
  headerPages: NavPageData[];
  footerPages: NavPageData[];
  isDisabled?: boolean;
  gateState?: EffectiveStoreState;
  publicStatus?: string;
  publicNoticeCopy?: string | null;
}

export async function resolveStorefront(
  supabase: SupabaseClient,
  subdomain: string
): Promise<StorefrontData | null> {
  const config = await getStoreConfigBySubdomain(supabase, subdomain);

  if (!config) return null;

  const storeAny = config.store as any;
  const publicStatus: string = storeAny.public_status || "active";
  const publicNoticeCopy: string | null = storeAny.public_notice_copy || null;
  const gateState = getEffectiveState(storeAny);

  // Check if store is gated (disabled, suspended_unpaid, paused_full, trashed)
  if (!isStorePubliclyAccessible(gateState)) {
    return {
      config,
      products: [],
      categories: [],
      headerPages: [],
      footerPages: [],
      isDisabled: true,
      gateState,
      publicStatus,
      publicNoticeCopy,
    };
  }

  const [productsRes, categoriesRes, headerPagesRes, footerPagesRes] = await Promise.all([
    supabase
      .from("products")
      .select("*, product_categories(category_id), product_variants(id, stock, active, price, compare_at_price)")
      .eq("store_id", config.store.id)
      .eq("active", true)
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

  return {
    config,
    products: (productsRes.data || []) as Product[],
    categories: categoriesRes.data || [],
    headerPages: (headerPagesRes.data || []) as NavPageData[],
    footerPages: (footerPagesRes.data || []) as NavPageData[],
    publicStatus,
    publicNoticeCopy,
  };
}

