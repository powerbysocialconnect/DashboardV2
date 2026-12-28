/** Reading a product's options and variants for the cards and the quick add window. */
import { getActiveVariants, resolveImage, valuesInOrder } from "@/lib/commerce/productUtils";

export interface OptionGroup {
  id: string;
  name: string;
  values: { id: string; value: string }[];
}

export function optionGroups(product: any): OptionGroup[] {
  return [...(product?.product_option_groups ?? [])]
    .sort((a: any, b: any) => (a.position || 0) - (b.position || 0))
    .map((group: any) => ({
      id: String(group.id),
      name: String(group.name ?? ""),
      values: valuesInOrder<any>(group.product_option_values).map((v: any) => ({ id: String(v.id), value: String(v.value ?? "") })),
    }))
    .filter((group) => group.values.length > 0);
}

function valueIds(variant: any): string[] {
  return (variant?.product_variant_options ?? []).map((option: any) => {
    const value = Array.isArray(option?.product_option_values) ? option.product_option_values[0] : option?.product_option_values;
    return String(option?.option_value_id ?? value?.id ?? "");
  });
}

/** Active variants that carry every picked value. */
export function variantsWith(product: any, picked: Record<string, string>): any[] {
  const wanted = Object.values(picked);
  return getActiveVariants(product).filter((variant: any) => {
    const own = valueIds(variant);
    return wanted.every((id) => own.includes(id));
  });
}

export const isColourGroup = (name: string) => /^(colou?r|finish)$/i.test(name.trim());

/** The bag shows the packshot where the sample data carries one, else the usual photo. */
export const bagImage = (product: any, variant?: any): string =>
  variant?.image_url || product?.bag_image || resolveImage(product, variant);
