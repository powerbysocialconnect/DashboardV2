import type { SupabaseClient } from "@supabase/supabase-js";
import { SEED_TAB_TITLES, STORE_TABS_SELECT, TAB_OVERRIDES_SELECT, type StoreTab, type TabOverride } from "@/lib/products/resolveTabs";
import { isBlankHtml, sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";

export const STANDARD_TAB_KEYS = Object.keys(SEED_TAB_TITLES);
export const isStandardTab = (key: string) => STANDARD_TAB_KEYS.includes(key);

const KEY_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** Store tab key from a title: lower case, "_" between words, unique, never "custom-…". */
export function tabKeyFromTitle(title: string, existing: string[]): string {
  let base = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 56);
  if (!base || !KEY_RE.test(base)) base = "tab";
  if (base.startsWith("custom")) base = `tab_${base}`.slice(0, 56);
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const k = `${base}_${n}`;
    if (!taken.has(k)) return k;
  }
}

export const newCustomTabKey = () =>
  `custom-${Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, "0")).join("")}`;

export interface StoreTabRow extends StoreTab {
  id: string;
}

export type TabMode = "default" | "custom" | "hidden";

export interface ProductTabChoice {
  mode: TabMode;
  title: string;
  body: string;
}

export interface CustomProductTab {
  key: string;
  title: string;
  body: string;
}

export interface ProductTabsState {
  choices: Record<string, ProductTabChoice>;
  customs: CustomProductTab[];
  /** Override keys that existed when loaded (to delete removed ones). */
  loadedKeys: string[];
}

export const EMPTY_PRODUCT_TABS: ProductTabsState = { choices: {}, customs: [], loadedKeys: [] };

export async function loadStoreTabs(supabase: SupabaseClient, storeId: string): Promise<StoreTabRow[]> {
  const { data, error } = await supabase
    .from("store_product_tabs")
    .select(`id, ${STORE_TABS_SELECT}`)
    .eq("store_id", storeId)
    .order("position", { ascending: true });
  if (error) throw error;
  return (data || []) as StoreTabRow[];
}

export function stateFromOverrides(rows: TabOverride[]): ProductTabsState {
  const choices: Record<string, ProductTabChoice> = {};
  const customs: CustomProductTab[] = [];
  for (const o of rows) {
    if (o.tab_key.startsWith("custom-")) {
      customs.push({ key: o.tab_key, title: o.title || "", body: o.body_html || "" });
      continue;
    }
    choices[o.tab_key] = {
      mode: o.hidden ? "hidden" : "custom",
      title: o.title || "",
      body: o.body_html || "",
    };
  }
  return { choices, customs, loadedKeys: rows.map((o) => o.tab_key) };
}

export async function loadProductTabs(supabase: SupabaseClient, productId: string): Promise<ProductTabsState> {
  const { data, error } = await supabase.from("product_tab_overrides").select(TAB_OVERRIDES_SELECT).eq("product_id", productId);
  if (error) throw error;
  return stateFromOverrides((data || []) as TabOverride[]);
}

const clean = (html: string) => {
  const s = sanitizeProductHtml(html || "");
  return isBlankHtml(s) ? null : s;
};

/** Override rows the state describes (for saving and for the preview). Only enabled store tabs are managed. */
export function toOverrides(state: ProductTabsState, enabledKeys: string[]): TabOverride[] {
  const rows: TabOverride[] = [];
  for (const key of enabledKeys) {
    const c = state.choices[key];
    if (!c || c.mode === "default") continue;
    if (c.mode === "hidden") rows.push({ tab_key: key, title: null, body_html: null, hidden: true });
    else rows.push({ tab_key: key, title: c.title.trim() || null, body_html: clean(c.body), hidden: false });
  }
  for (const t of state.customs) {
    rows.push({ tab_key: t.key, title: t.title.trim() || null, body_html: clean(t.body), hidden: false });
  }
  return rows;
}

/** Problems that would fail the table checks, or null. */
export function productTabsError(state: ProductTabsState): string | null {
  for (const t of state.customs) {
    if (!t.title.trim()) return "Give every product tab a title.";
    if (t.title.trim().length > 60) return "Keep tab titles to 60 characters or fewer.";
  }
  for (const c of Object.values(state.choices)) {
    if (c.mode === "custom" && c.title.trim().length > 60) return "Keep tab titles to 60 characters or fewer.";
  }
  return null;
}

/** Upsert the overrides the state wants; delete managed ones it no longer wants. */
export async function saveProductTabs(
  supabase: SupabaseClient,
  productId: string,
  state: ProductTabsState,
  enabledKeys: string[]
): Promise<{ error: string | null }> {
  const rows = toOverrides(state, enabledKeys);
  const keep = new Set(rows.map((r) => r.tab_key));
  // Managed keys: enabled store tabs and product-only tabs. Overrides on turned-off store tabs stay.
  const managed = (k: string) => k.startsWith("custom-") || enabledKeys.includes(k);
  const remove = state.loadedKeys.filter((k) => managed(k) && !keep.has(k));

  if (remove.length) {
    const { error } = await supabase.from("product_tab_overrides").delete().eq("product_id", productId).in("tab_key", remove);
    if (error) return { error: error.message };
  }
  if (rows.length) {
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("product_tab_overrides")
      .upsert(rows.map((r) => ({ product_id: productId, ...r, updated_at: now })), { onConflict: "product_id,tab_key" });
    if (error) return { error: error.message };
  }
  return { error: null };
}
