import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Beauty Klub home-section jumps only render when their product shelf has products, and shelves
 * with an offset page through the same list the full storefront uses. The shell therefore loads
 * the same newest-200 list (same filters, same order) for Beauty Klub only, and passes it on.
 */
export async function beautyKlubProductList(supabase: SupabaseClient, storeId: string): Promise<any[]> {
  const { data } = await supabase
    .from("products")
    .select("id, category_id, product_categories(category_id)")
    .eq("store_id", storeId)
    .eq("active", true)
    .eq("visibility", "visible")
    .order("created_at", { ascending: false })
    .limit(200);
  return data || [];
}
