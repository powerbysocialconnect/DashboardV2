import { getActiveVariants, valuesInOrder } from "@/lib/commerce/productUtils";

export interface OptionGroup {
  id: string;
  name: string;
  values: { id: string; value: string }[];
}

export function optionGroups(product: any): OptionGroup[] {
  return [...(product.product_option_groups ?? [])]
    .sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0))
    .map((g: any) => ({
      id: String(g.id),
      name: String(g.name ?? ""),
      values: valuesInOrder<any>(g.product_option_values).map((v: any) => ({ id: String(v.id), value: String(v.value) })),
    }))
    .filter((g) => g.values.length > 0);
}

export function valueIds(variant: any): string[] {
  return (variant?.product_variant_options ?? []).map((o: any) =>
    String(o.option_value_id ?? (Array.isArray(o.product_option_values) ? o.product_option_values[0] : o.product_option_values)?.id)
  );
}

/** Variants on sale that carry every value picked so far. */
export function variantsWith(product: any, picked: Record<string, string>): any[] {
  const wanted = Object.values(picked);
  return getActiveVariants(product).filter((v: any) => {
    const own = valueIds(v);
    return wanted.every((id) => own.includes(id));
  });
}
