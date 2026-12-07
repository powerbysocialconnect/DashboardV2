import type { SupabaseClient } from "@supabase/supabase-js";
import { planVariantMatrix, VariantLimitError, VARIANT_LIMIT, type VariantRow } from "@/lib/commerce/variantMatrix";

export type AttributeDisplay = "buttons" | "dropdown" | "swatch";

export interface StoreAttributeValue {
  id: string;
  value: string;
  swatch_hex: string | null;
  image_url: string | null;
  position: number;
}

export interface StoreAttribute {
  id: string;
  name: string;
  display: AttributeDisplay;
  position: number;
  values: StoreAttributeValue[];
}

export interface VariantGroupValue {
  value: string;
  attributeValueId: string | null;
}

export interface VariantGroup {
  /** Stable client key for React lists. */
  key: string;
  name: string;
  attributeId: string | null;
  values: VariantGroupValue[];
}

export interface VariantGridRow extends VariantRow {
  /** True once the merchant edits cost; only then is cost sent (omit = keep saved value). */
  costTouched?: boolean;
}

export interface VariantsState {
  groups: VariantGroup[];
  rows: VariantGridRow[];
  /** Combination count when it is over the limit, else null. */
  overLimit: number | null;
}

export const EMPTY_VARIANTS: VariantsState = { groups: [], rows: [], overLimit: null };

export const VARIANT_LIMIT_MESSAGE = `Up to ${VARIANT_LIMIT} variants. Remove some option values.`;

let keySeq = 0;
export const newGroupKey = () => `g${Date.now().toString(36)}${(keySeq++).toString(36)}`;

/** Re-plan the grid after the options change. Keeps typed data for surviving rows. */
export function replanRows(state: VariantsState, groups: VariantGroup[], defaults: Partial<VariantRow>): VariantsState {
  try {
    const rows = planVariantMatrix(
      groups.map((g) => ({ name: g.name, values: g.values.map((v) => v.value) })),
      state.rows,
      defaults
    ) as VariantGridRow[];
    // Keep exactly one default when there are rows.
    if (rows.length > 0 && !rows.some((r) => r.is_default)) rows[0] = { ...rows[0], is_default: true };
    return { groups, rows, overLimit: null };
  } catch (err) {
    if (err instanceof VariantLimitError) return { groups, rows: state.rows, overLimit: err.count };
    throw err;
  }
}

/** Blocking problems before save, or null. */
export function variantsError(state: VariantsState, basePrice: number | null = null): string | null {
  if (state.overLimit) return VARIANT_LIMIT_MESSAGE;
  const named = state.groups.filter((g) => g.name.trim() || g.values.length);
  const seen = new Set<string>();
  for (const g of named) {
    if (!g.name.trim()) return "Give every option a name.";
    if (g.values.length === 0) return `Add at least one value to ${g.name.trim()}.`;
    const k = g.name.trim().toLowerCase();
    if (seen.has(k)) return `Two options are called ${g.name.trim()}. Use different names.`;
    seen.add(k);
  }
  for (const r of state.rows) {
    // An empty price means "same as the product price" (checkout falls back to it).
    const own = num(r.price);
    if (r.price !== null && r.price !== undefined && (own === null || own < 0)) return "Prices must be 0 or more.";
    const price = own ?? basePrice;
    if (r.sale_price !== null && r.sale_price !== undefined && price !== null && Number(r.sale_price) >= price) {
      return "A sale price must be lower than the price.";
    }
    if (!Number.isInteger(Number(r.stock ?? 0)) || Number(r.stock ?? 0) < 0) return "Stock must be a whole number of 0 or more.";
  }
  return null;
}

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** RPC payload for save_product_variants. Cost is included only when the merchant changed it. */
export function toSavePayload(state: VariantsState) {
  const groups = state.groups
    .filter((g) => g.name.trim() && g.values.length)
    .map((g) => ({
      name: g.name.trim(),
      attribute_id: g.attributeId,
      values: g.values.map((v) => ({ value: v.value.trim(), attribute_value_id: v.attributeValueId })),
    }));
  const variants = groups.length === 0 ? [] : state.rows.map((r) => {
    const out: Record<string, unknown> = {
      options: r.options,
      sku: r.sku || null,
      price: num(r.price),
      compare_at_price: num(r.compare_at_price),
      sale_price: num(r.sale_price),
      stock: Math.max(0, Math.trunc(Number(r.stock ?? 0))),
      image_url: r.image_url || null,
      active: r.active !== false,
      is_default: Boolean(r.is_default),
      barcode: r.barcode || null,
      weight: num(r.weight),
    };
    if (r.costTouched) out.cost = num(r.cost);
    return out;
  });
  return { groups, variants };
}

export interface SaveVariantsResult {
  created: number;
  updated: number;
  deactivated: number;
  deleted: number;
}

export async function saveVariants(supabase: SupabaseClient, productId: string, state: VariantsState) {
  const { groups, variants } = toSavePayload(state);
  const { data, error } = await supabase.rpc("save_product_variants", {
    p_product_id: productId,
    p_groups: groups,
    p_variants: variants,
  });
  if (error) return { ok: false as const, error: error.message };
  return { ok: true as const, result: data as SaveVariantsResult };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Saved. 2 added, 1 turned off because it has orders". */
export function variantSaveMessage(r: SaveVariantsResult | null | undefined): string {
  if (!r) return "Saved.";
  const parts: string[] = [];
  if (r.created) parts.push(`${r.created} added`);
  if (r.deleted) parts.push(`${r.deleted} removed`);
  if (r.deactivated) parts.push(`${r.deactivated} turned off because ${r.deactivated === 1 ? "it has" : "they have"} orders`);
  return parts.length ? `Saved. ${parts.join(", ")}` : "Saved.";
}

export async function loadStoreAttributes(supabase: SupabaseClient, storeId: string): Promise<StoreAttribute[]> {
  const { data, error } = await supabase
    .from("store_attributes")
    .select("id, name, display, position, store_attribute_values(id, value, swatch_hex, image_url, position)")
    .eq("store_id", storeId)
    .order("position", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return (data || []).map((a: any) => ({
    id: a.id,
    name: a.name,
    display: a.display,
    position: a.position,
    values: [...(a.store_attribute_values || [])].sort((x: any, y: any) => x.position - y.position || x.value.localeCompare(y.value)),
  }));
}

/** Groups, rows and costs for the edit page. */
export async function loadVariantsState(supabase: SupabaseClient, productId: string): Promise<VariantsState> {
  const { data, error } = await supabase
    .from("products")
    .select(
      `product_option_groups(id, name, position, attribute_id, product_option_values(id, value, position, attribute_value_id)),
       product_variants(id, sku, price, compare_at_price, sale_price, stock, image_url, active, is_default, barcode, weight, position,
         product_variant_options(option_value_id))`
    )
    .eq("id", productId)
    .single();
  if (error) throw error;

  const rawGroups = [...((data as any).product_option_groups || [])].sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0));
  const valueById = new Map<string, { group: string; value: string }>();
  const groups: VariantGroup[] = rawGroups.map((g: any) => {
    const vals = [...(g.product_option_values || [])].sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0));
    for (const v of vals) valueById.set(v.id, { group: g.name, value: v.value });
    return {
      key: newGroupKey(),
      name: g.name,
      attributeId: g.attribute_id ?? null,
      values: vals.map((v: any) => ({ value: v.value, attributeValueId: v.attribute_value_id ?? null })),
    };
  });

  const variants = [...((data as any).product_variants || [])].sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0));
  const costs = new Map<string, number | null>();
  if (variants.length) {
    const { data: costRows } = await supabase
      .from("product_variant_costs")
      .select("variant_id, cost")
      .in("variant_id", variants.map((v: any) => v.id));
    for (const c of costRows || []) costs.set((c as any).variant_id, (c as any).cost);
  }

  const rows: VariantGridRow[] = variants.map((v: any) => {
    const options: Record<string, string> = {};
    for (const link of v.product_variant_options || []) {
      const hit = valueById.get(link.option_value_id);
      if (hit) options[hit.group] = hit.value;
    }
    return {
      id: v.id,
      options,
      sku: v.sku,
      price: num(v.price),
      compare_at_price: num(v.compare_at_price),
      sale_price: num(v.sale_price),
      stock: v.stock ?? 0,
      image_url: v.image_url,
      active: v.active !== false,
      is_default: Boolean(v.is_default),
      barcode: v.barcode,
      weight: num(v.weight),
      cost: costs.has(v.id) ? num(costs.get(v.id)) : null,
    };
  });

  return { groups, rows, overLimit: null };
}

/** Shape ProductContentSection's colourValues() expects. */
export const groupsForColours = (groups: VariantGroup[]) => groups.map((g) => ({ name: g.name, values: g.values.map((v) => ({ value: v.value })) }));
