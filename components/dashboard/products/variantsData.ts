import type { SupabaseClient } from "@supabase/supabase-js";
import { planVariantMatrix, variantKey, VariantLimitError, VARIANT_LIMIT, type VariantRow } from "@/lib/commerce/variantMatrix";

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
  /** product_option_groups.id once saved; lets the RPC rename the group instead of replacing it. */
  id?: string | null;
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
  /**
   * Rows that dropped out of the grid this session (value or option removed), by variant key.
   * Re-adding the value restores them, so typed stock/SKU/price/image isn't lost.
   */
  stash?: Record<string, VariantGridRow>;
}

export const EMPTY_VARIANTS: VariantsState = { groups: [], rows: [], overLimit: null, stash: {} };

/**
 * New rows start without their own price: empty means "use the product price" at checkout.
 * (Copying the product price would freeze it, and on New product it is still 0.)
 */
export const NEW_VARIANT_DEFAULTS: Partial<VariantRow> = { price: null };

export const VARIANT_LIMIT_MESSAGE = `Up to ${VARIANT_LIMIT} variants. Remove some option values.`;

let keySeq = 0;
export const newGroupKey = () => `g${Date.now().toString(36)}${(keySeq++).toString(36)}`;

const lowerKeys = (o: Record<string, string>) =>
  new Map(Object.entries(o || {}).map(([k, v]) => [k.trim().toLowerCase(), String(v).trim()]));

/** Same value for every option both rows have, and at least one option in common. */
function compatible(a: Record<string, string>, b: Record<string, string>): boolean {
  const la = lowerKeys(a);
  const lb = lowerKeys(b);
  let shared = 0;
  for (const [k, v] of la) {
    if (!lb.has(k)) continue;
    if (lb.get(k) !== v) return false;
    shared++;
  }
  return shared > 0;
}

/**
 * Re-plan the grid after the options change, losing as little typed data as possible:
 * 1. rows whose combination survives keep everything (planVariantMatrix);
 * 2. a combination that comes back (value removed, then added again) gets its stashed row;
 * 3. after adding or removing an option, each old row carries over to the first new
 *    combination that agrees with it (Clay / S -> Clay / S / Cotton), id included, so the
 *    RPC updates that variant instead of replacing it.
 * Rows that end up nowhere go to the stash. Turned-off rows are never carried, only stashed.
 * Turned-off "option removed" leftovers (kept in the database for order history) take no part:
 * they could otherwise match a live combination once an option is removed. They leave the grid;
 * the RPC keeps them turned off because they have orders.
 */
export function replanRows(state: VariantsState, groups: VariantGroup[], defaults: Partial<VariantRow>): VariantsState {
  const live = state.rows.filter((r) => !(r.active === false && missingOptions(r, state.groups).length > 0));
  let planned: VariantGridRow[];
  try {
    planned = planVariantMatrix(
      groups.map((g) => ({ name: g.name, values: g.values.map((v) => v.value) })),
      live,
      defaults
    ) as VariantGridRow[];
  } catch (err) {
    if (err instanceof VariantLimitError) return { ...state, groups, overLimit: err.count };
    throw err;
  }

  const plannedKeys = new Set(planned.map((r) => variantKey(r.options)));
  const oldKeys = new Set(live.map((r) => variantKey(r.options)));
  const lost = live.filter((r) => !plannedKeys.has(variantKey(r.options)));
  const stash: Record<string, VariantGridRow> = { ...(state.stash || {}) };

  const rows = planned.map((row) => {
    const k = variantKey(row.options);
    if (oldKeys.has(k)) return row;
    const saved = stash[k];
    if (saved) {
      delete stash[k];
      return { ...saved, options: row.options };
    }
    const i = lost.findIndex((o) => o.active !== false && compatible(o.options, row.options));
    if (i >= 0) {
      const [from] = lost.splice(i, 1);
      return { ...from, options: row.options };
    }
    return row;
  });
  for (const o of lost) stash[variantKey(o.options)] = o;

  // Keep exactly one default when there are rows.
  if (rows.length > 0 && !rows.some((r) => r.is_default)) rows[0] = { ...rows[0], is_default: true };
  if (rows.filter((r) => r.is_default).length > 1) {
    let seen = false;
    for (let i = 0; i < rows.length; i++) {
      if (!rows[i].is_default) continue;
      if (seen) rows[i] = { ...rows[i], is_default: false };
      seen = true;
    }
  }
  return { groups, rows, overLimit: null, stash };
}

/**
 * Rename an option without losing variant data: rows and stash move to the new name, then the
 * grid is re-planned. Returns null when another option already has that name (case-insensitive).
 */
export function renameGroup(
  state: VariantsState,
  key: string,
  name: string,
  defaults: Partial<VariantRow>
): VariantsState | null {
  const group = state.groups.find((g) => g.key === key);
  if (!group) return state;
  const from = group.name.trim();
  const to = name.trim();
  // Clearing a named option is refused too (it would drop the option from every variant).
  if (from && !to) return null;
  if (to && state.groups.some((g) => g.key !== key && g.name.trim().toLowerCase() === to.toLowerCase())) return null;
  const groups = state.groups.map((g) => (g.key === key ? { ...g, name } : g));
  if (!from || !to || from === to) return replanRows(state, groups, defaults);

  const move = (o: Record<string, string>) => {
    if (!(from in o)) return o;
    const { [from]: v, ...rest } = o;
    return { ...rest, [to]: v };
  };
  const rows = state.rows.map((r) => ({ ...r, options: move(r.options) }));
  const stash: Record<string, VariantGridRow> = {};
  for (const r of Object.values(state.stash || {})) {
    const moved = { ...r, options: move(r.options) };
    stash[variantKey(moved.options)] = moved;
  }
  // Old-group check in replanRows must see the new name too, or every turned-off row looks "option removed".
  return replanRows({ ...state, groups, rows, stash }, groups, defaults);
}

/** Options the row has no value for (it was made before an option or value was removed). */
export function missingOptions(row: VariantRow, groups: VariantGroup[]): string[] {
  const have = lowerKeys(row.options);
  return groups
    .filter((g) => g.name.trim() && g.values.length)
    .filter((g) => {
      const v = have.get(g.name.trim().toLowerCase());
      return !v || !g.values.some((x) => x.value.trim() === v);
    })
    .map((g) => g.name.trim());
}

/** Rows a change would drop that hold data the merchant typed (for a confirmation). */
export function droppedRowsWithData(before: VariantsState, after: VariantsState): VariantGridRow[] {
  // Rows that lost their place are exactly the ones replanRows just put in the stash
  // (carried rows moved onto a new combination, so they don't count).
  const newlyStashed = Object.entries(after.stash || {})
    .filter(([k, r]) => before.stash?.[k] !== r)
    .map(([, r]) => r);
  return newlyStashed.filter((r) => {
    return Boolean(
      r.id ||
        (r.sku && String(r.sku).trim()) ||
        (r.barcode && String(r.barcode).trim()) ||
        r.image_url ||
        Number(r.stock ?? 0) > 0 ||
        (r.price !== null && r.price !== undefined) ||
        (r.sale_price !== null && r.sale_price !== undefined) ||
        (r.cost !== null && r.cost !== undefined)
    );
  });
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
      id: g.id ?? null,
      name: g.name.trim(),
      attribute_id: g.attributeId,
      values: g.values.map((v) => ({ value: v.value.trim(), attribute_value_id: v.attributeValueId })),
    }));
  const variants = groups.length === 0 ? [] : state.rows.map((r) => {
    const out: Record<string, unknown> = {
      // Lets the RPC keep a variant whose options changed (an option was added or removed).
      id: r.id ?? null,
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
      id: g.id,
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

  return { groups, rows, overLimit: null, stash: {} };
}

/** Shape ProductContentSection's colourValues() expects. */
export const groupsForColours = (groups: VariantGroup[]) => groups.map((g) => ({ name: g.name, values: g.values.map((v) => ({ value: v.value })) }));
