/**
 * Variant matrix planning for the product editor. Pure: the dashboard turns option groups into
 * one row per combination, keeping whatever the merchant already typed for rows that survive.
 * The database RPC `save_product_variants` matches rows by the same key, so ids stay stable.
 */

export const VARIANT_LIMIT = 100;

export class VariantLimitError extends Error {
  count: number;
  constructor(count: number) {
    super(`A product can have at most ${VARIANT_LIMIT} variants (this would make ${count}).`);
    this.name = "VariantLimitError";
    this.count = count;
  }
}

export interface OptionGroupInput {
  name: string;
  values: string[];
}

export interface VariantRow {
  id?: string;
  options: Record<string, string>;
  sku?: string | null;
  price?: number | null;
  compare_at_price?: number | null;
  sale_price?: number | null;
  stock?: number;
  image_url?: string | null;
  active?: boolean;
  is_default?: boolean;
  barcode?: string | null;
  weight?: number | null;
  cost?: number | null;
  [extra: string]: unknown;
}

/** Same rule as the RPC: lower-cased group names, sorted, exact values. */
export function variantKey(options: Record<string, string>): string {
  return Object.entries(options || {})
    .map(([k, v]) => [k.trim().toLowerCase(), String(v).trim()] as const)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("|");
}

function cleanGroups(groups: OptionGroupInput[]): OptionGroupInput[] {
  const out: OptionGroupInput[] = [];
  for (const g of groups || []) {
    const name = (g?.name || "").trim();
    if (!name) continue;
    const seen = new Set<string>();
    const values: string[] = [];
    for (const raw of g.values || []) {
      const v = String(raw ?? "").trim();
      if (!v || seen.has(v)) continue;
      seen.add(v);
      values.push(v);
    }
    if (values.length > 0) out.push({ name, values });
  }
  return out;
}

export function planVariantMatrix(
  groups: OptionGroupInput[],
  existing: VariantRow[],
  defaults: Partial<VariantRow>
): VariantRow[] {
  const clean = cleanGroups(groups);
  if (clean.length === 0) return [];

  const count = clean.reduce((n, g) => n * g.values.length, 1);
  if (count > VARIANT_LIMIT) throw new VariantLimitError(count);

  const byKey = new Map<string, VariantRow>();
  for (const row of existing || []) {
    const key = variantKey(row.options);
    if (!byKey.has(key)) byKey.set(key, row);
  }

  let combos: Record<string, string>[] = [{}];
  for (const g of clean) {
    const next: Record<string, string>[] = [];
    for (const combo of combos) for (const v of g.values) next.push({ ...combo, [g.name]: v });
    combos = next;
  }

  return combos.map((options) => {
    const prev = byKey.get(variantKey(options));
    if (prev) return { ...prev, options };
    return {
      sku: null,
      price: null,
      compare_at_price: null,
      sale_price: null,
      image_url: null,
      barcode: null,
      weight: null,
      is_default: false,
      ...defaults,
      stock: defaults.stock ?? 0,
      active: defaults.active ?? true,
      options,
    };
  });
}
