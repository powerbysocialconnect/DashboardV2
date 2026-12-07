import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Cost per item lives in public.product_costs (owner/admin RLS only), never on
 * products, so it cannot reach the storefront. Use the signed-in owner's client.
 */
export async function loadProductCost(supabase: SupabaseClient, productId: string): Promise<number | null> {
  const { data } = await supabase
    .from("product_costs")
    .select("cost_per_item")
    .eq("product_id", productId)
    .maybeSingle();
  return data?.cost_per_item == null ? null : Number(data.cost_per_item);
}

export async function saveProductCost(
  supabase: SupabaseClient,
  productId: string,
  cost: number | null
): Promise<{ error: Error | null }> {
  if (cost === null) {
    const { error } = await supabase.from("product_costs").delete().eq("product_id", productId);
    return { error: error ? new Error(error.message) : null };
  }
  const { error } = await supabase
    .from("product_costs")
    .upsert({ product_id: productId, cost_per_item: cost, updated_at: new Date().toISOString() }, { onConflict: "product_id" });
  return { error: error ? new Error(error.message) : null };
}
