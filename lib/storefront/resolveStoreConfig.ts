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

export interface StorefrontPageMeta {
  headline?: string;
  message?: string;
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
  accessMode?: string;
  passwordVersion?: number;
  storefrontPage?: StorefrontPageMeta | null;
}

export interface ResolveStorefrontOptions {
  allowPasswordUnlocked?: boolean;
}

export async function resolveStorefront(
  supabase: SupabaseClient,
  subdomain: string,
  options?: ResolveStorefrontOptions
): Promise<StorefrontData | null> {
  const config = await getStoreConfigBySubdomain(supabase, subdomain);

  if (!config) return null;

  const storeAny = config.store as unknown as Record<string, unknown>;
  const publicStatus = (storeAny.public_status as string) || "active";
  const publicNoticeCopy = (storeAny.public_notice_copy as string | null) || null;

  let accessMode = storeAny.access_mode as string | undefined;
  let passwordVersion =
    typeof storeAny.storefront_password_version === "number"
      ? storeAny.storefront_password_version
      : 0;
  let storefrontPage =
    (storeAny.storefront_page as StorefrontPageMeta | null | undefined) ?? null;

  if (accessMode === undefined) {
    const { data: accessRow } = await supabase
      .from("stores")
      .select("access_mode, storefront_password_version, storefront_page")
      .eq("id", config.store.id)
      .maybeSingle();
    if (accessRow) {
      const row = accessRow as Record<string, unknown>;
      accessMode = (row.access_mode as string | undefined) ?? "public";
      passwordVersion =
        typeof row.storefront_password_version === "number"
          ? row.storefront_password_version
          : 0;
      storefrontPage = (row.storefront_page as StorefrontPageMeta | null | undefined) ?? null;
    } else {
      accessMode = "public";
    }
  }

  const gateState = getEffectiveState({
    public_status: publicStatus,
    billing_status: storeAny.billing_status as string | null | undefined,
    is_disabled: storeAny.is_disabled as boolean | null | undefined,
    grace_ends_at: storeAny.grace_ends_at as string | null | undefined,
    access_mode: accessMode,
  });

  // Check if store is gated (disabled, suspended_unpaid, paused_full, trashed, or locked password)
  const unlockedPasswordStore =
    gateState === "password_locked" && Boolean(options?.allowPasswordUnlocked);

  if (!isStorePubliclyAccessible(gateState) && !unlockedPasswordStore) {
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
      accessMode,
      passwordVersion,
      storefrontPage,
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
    gateState,
    publicStatus,
    publicNoticeCopy,
    accessMode,
    passwordVersion,
    storefrontPage,
  };
}

