import { str } from "@/components/themes/shop-kit/shared";
import { getProductCardImageSrc } from "@/lib/commerce/productUtils";

export interface OptionValue {
  id: string;
  value: string;
}

export interface OptionGroup {
  id: string;
  name: string;
  values: OptionValue[];
}

export const isColourGroup = (name: string) => /colou?r/i.test(name);

export function optionGroups(product: any): OptionGroup[] {
  const raw = Array.isArray(product?.product_option_groups) ? product.product_option_groups : [];
  return [...raw]
    .sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0))
    .map((g: any) => ({
      id: String(g.id),
      name: String(g.name ?? ""),
      values: Array.isArray(g.product_option_values)
        ? [...g.product_option_values]
            .sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0))
            .map((v: any) => ({ id: String(v.id), value: String(v.value ?? "") }))
        : [],
    }))
    .filter((g) => g.values.length > 0);
}

export function variantValuesMap(variant: any): Record<string, string> {
  const out: Record<string, string> = {};
  const opts = Array.isArray(variant?.product_variant_options) ? variant.product_variant_options : [];
  for (const o of opts) {
    const val = o?.product_option_values;
    if (val?.option_group_id && val?.value !== undefined) {
      out[String(val.option_group_id)] = String(val.value);
    }
  }
  return out;
}

export function productImage(product: any): string {
  return (
    getProductCardImageSrc(product?.image_urls ?? product?.images) ||
    str(product?.card_image) ||
    str(product?.image_url) ||
    ""
  );
}

export function productCategories(product: any, categories: any[]): string[] {
  const ids = new Set<string>();
  if (product?.category_id) ids.add(String(product.category_id));
  if (Array.isArray(product?.category_ids)) {
    for (const id of product.category_ids) {
      if (id) ids.add(String(id));
    }
  }
  const slugs: string[] = [];
  for (const cat of categories) {
    if (ids.has(String(cat?.id)) && cat?.slug) slugs.push(String(cat.slug).toLowerCase());
    if (ids.has(String(cat?.id)) && cat?.id) slugs.push(String(cat.id));
  }
  return slugs;
}

export function matchesCategory(product: any, categoryKey: string, categories: any[]): boolean {
  const target = str(categoryKey).trim().toLowerCase();
  if (!target || target === "all") return true;
  const cat = categories.find(
    (c: any) => String(c?.id).toLowerCase() === target || String(c?.slug).toLowerCase() === target
  );
  const targetId = cat ? String(cat.id) : target;
  const targetSlug = cat ? String(cat.slug).toLowerCase() : target;
  if (String(product?.category_id ?? "") === targetId) return true;
  if (Array.isArray(product?.category_ids) && product.category_ids.map(String).includes(targetId)) return true;
  if (Array.isArray(product?.category_ids) && product.category_ids.map((x: any) => String(x).toLowerCase()).includes(targetSlug)) return true;
  if (String(product?.category_slug ?? "").toLowerCase() === targetSlug) return true;
  return false;
}

export function parseSubLinks(raw: unknown): Array<{ label: string; link: string }> {
  return str(raw)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, ...rest] = line.split("|");
      return { label: (label ?? "").trim(), link: rest.join("|").trim() || "/" };
    })
    .filter((item) => item.label.length > 0);
}

export function buildCartItemPayload(product: any, variant: any | null, quantity = 1) {
  const groups = optionGroups(product);
  const selections: Record<string, string> = {};
  let variantName = "";
  if (variant) {
    const map = variantValuesMap(variant);
    const parts: string[] = [];
    for (const g of groups) {
      if (map[g.id]) {
        selections[g.name] = map[g.id];
        parts.push(map[g.id]);
      }
    }
    variantName = parts.join(" / ");
  }
  const price = Number(variant?.sale_price ?? variant?.price ?? product?.sale_price ?? product?.price ?? 0);
  const stock = variant ? Number(variant.stock ?? 0) : Number(product?.stock ?? 0);
  return {
    id: variant ? `${product.id}__${variant.id}` : String(product.id),
    product_id: String(product.id),
    variant_id: variant ? String(variant.id) : null,
    variant_name: variantName || undefined,
    variant_selections: Object.keys(selections).length ? selections : undefined,
    name: String(product.name ?? ""),
    price,
    quantity,
    image: variant?.image_url || productImage(product),
    stock: Number.isFinite(stock) ? stock : undefined,
    is_demo: Boolean(product?.is_demo),
  };
}
