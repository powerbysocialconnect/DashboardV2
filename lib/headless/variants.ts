import { valuesInOrder } from "../commerce/productUtils";

export interface RawOptionGroup {
  id: string;
  name: string;
  position: number;
  product_option_values?: Array<{
    id: string;
    value: string;
    position?: number | null;
  }>;
}

export interface RawOptionValue {
  id: string;
  value: string;
  option_group_id: string;
}

export interface RawVariantOption {
  option_value_id: string;
  product_option_values?: RawOptionValue | RawOptionValue[] | null;
}

export interface RawProductVariant {
  id: string;
  sku: string | null;
  price: number | null;
  compare_at_price: number | null;
  stock: number;
  image_url: string | null;
  active: boolean;
  is_default: boolean;
  product_variant_options?: RawVariantOption[];
}

export interface NormalizedHeadlessVariant {
  id: string;
  sku: string | null;
  price: number;
  compare_at_price: number | null;
  stock: number;
  image_url: string | null;
  is_default: boolean;
  option_values: Record<string, string>;
  option_value_ids: string[];
}

export function normalizeHeadlessVariants(
  rawVariants: RawProductVariant[] | null | undefined,
  optionGroups: RawOptionGroup[] | null | undefined,
  fallbackPrice: number,
  fallbackCompareAtPrice: number | null = null
): NormalizedHeadlessVariant[] {
  const activeVariants = (rawVariants || []).filter((v) => v.active);
  const groups = optionGroups || [];

  return activeVariants.map((v) => {
    const option_values: Record<string, string> = {};

    (v.product_variant_options || []).forEach((vo) => {
      const optionValue = Array.isArray(vo.product_option_values)
        ? vo.product_option_values[0]
        : vo.product_option_values;
      if (!optionValue) return;

      const group = groups.find((og) => og.id === optionValue.option_group_id);
      if (group) {
        option_values[group.name] = optionValue.value;
        option_values[group.name.toLowerCase().trim()] = optionValue.value;
      }
    });

    return {
      id: v.id,
      sku: v.sku,
      price: v.price ?? fallbackPrice,
      compare_at_price: v.compare_at_price ?? fallbackCompareAtPrice,
      stock: v.stock,
      image_url: v.image_url,
      is_default: v.is_default,
      option_values,
      option_value_ids: (v.product_variant_options || []).map((vo) => vo.option_value_id),
    };
  });
}

export function pruneOptionGroups(
  optionGroups: RawOptionGroup[] | null | undefined,
  activeVariants: RawProductVariant[]
): RawOptionGroup[] {
  const usedOptionValueIds = new Set<string>();
  activeVariants.forEach((v) => {
    (v.product_variant_options || []).forEach((vo) => {
      usedOptionValueIds.add(vo.option_value_id);
    });
  });

  return (optionGroups || [])
    .map((group) => ({
      ...group,
      product_option_values: valuesInOrder(group.product_option_values).filter((val) =>
        usedOptionValueIds.has(val.id)
      ),
    }))
    .filter((group) => (group.product_option_values || []).length > 0)
    .sort((a, b) => a.position - b.position);
}
