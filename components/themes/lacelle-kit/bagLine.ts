/**
 * Pure product option and bag-line helpers for Lacelle.
 * Uses the exact same real Supabase shapes (`product_option_groups` / `product_variants`
 * / `product_variant_options`) and checkout line fields as `shelike-kit/addToBag` and
 * `ProductActions`.
 */
import { cartLineId } from "@/lib/commerce/cartLine";
import { describeModifiers, type ModifierInput, type ModifierSelection } from "@/lib/commerce/modifiers";
import { getCardPrice, hasVariants, pickDefaultVariant, resolveInventory, resolvePrice } from "@/lib/commerce/productUtils";
import { bagImage, optionGroups, variantsWith, type OptionGroup } from "@/components/themes/repvale-kit/options";

export type PickedOptions = Record<string, string>;

export function startingPickFor(product: any): PickedOptions {
  const groups = optionGroups(product);
  if (groups.length === 0) return {};

  const defaults =
    product?.defaultOptions && typeof product.defaultOptions === "object"
      ? (product.defaultOptions as Record<string, string>)
      : null;

  if (defaults) {
    const picked: PickedOptions = {};
    for (const group of groups) {
      const wanted = defaults[group.name];
      const match = wanted
        ? group.values.find((v) => v.value.toLowerCase() === wanted.toLowerCase())
        : undefined;
      picked[group.id] = (match ?? group.values[0]).id;
    }
    if (Object.keys(picked).length === groups.length) return picked;
  }

  const first = hasVariants(product) ? pickDefaultVariant(product) : null;
  return Object.fromEntries(
    groups.map((group) => {
      const own = group.values.find(
        (v) => first && variantsWith(product, { [group.id]: v.id }).some((x: any) => x.id === first.id)
      );
      return [group.id, (own ?? group.values[0]).id];
    })
  );
}

export function variantForPick(product: any, picked: PickedOptions): any | null {
  const groups = optionGroups(product);
  if (!hasVariants(product)) return null;
  if (!groups.every((g) => picked[g.id])) return null;
  return variantsWith(product, picked)[0] ?? null;
}

export function isOptionValueInStock(product: any, picked: PickedOptions, group: OptionGroup, valueId: string): boolean {
  const matches = variantsWith(product, { ...picked, [group.id]: valueId });
  if (matches.length === 0) return false;
  return matches.some((v: any) => resolveInventory(product, v) > 0);
}

export function clampProductQuantity(quantity: number, stock: number): number {
  const maxStock = stock > 0 ? stock : 1;
  const maxAllowed = Math.min(99, maxStock);
  return Math.max(1, Math.min(Math.floor(quantity) || 1, maxAllowed));
}

export function buildLacelleBagLine(
  product: any,
  variant: any | null,
  options?: {
    quantity?: number;
    modifierSelections?: ModifierSelection[];
    modifierKey?: string;
    modifierInputs?: ModifierInput[];
    modifierTotal?: number;
  }
) {
  const names = variant
    ? optionGroups(product).map((group) => {
        const own = group.values.find((v) =>
          variantsWith(product, { [group.id]: v.id }).some((x: any) => x.id === variant.id)
        );
        return [group.name, own?.value ?? ""] as const;
      })
    : [];

  const variantSelections = Object.fromEntries(names);
  const variantLabel = names
    .map(([, value]) => value)
    .filter(Boolean)
    .join(" / ");
  const modifierSelections = options?.modifierSelections ?? [];
  const modifierKey = options?.modifierKey ?? "";
  const modifierSummary = describeModifiers(modifierSelections);
  const basePrice = variant ? resolvePrice(product, variant) : getCardPrice(product).price;
  const unitPrice = basePrice + (options?.modifierTotal ?? 0);
  const stock = resolveInventory(product, variant);
  const quantity = clampProductQuantity(options?.quantity ?? 1, stock);

  const line: {
    id: string;
    product_id: string;
    variant_id: string | null;
    variant_name: string | null;
    variant_selections: Record<string, string>;
    name: string;
    price: number;
    image: string;
    quantity: number;
    modifiers?: ModifierInput[];
    modifier_key?: string;
    modifier_summary?: string | null;
  } = {
    id: cartLineId(product.id, variant?.id ?? null, modifierKey || null),
    product_id: product.id,
    variant_id: variant?.id ?? null,
    variant_name: [variantLabel, modifierSummary].filter(Boolean).join(" · ") || null,
    variant_selections: variantSelections,
    name: product.name,
    price: unitPrice,
    image: bagImage(product, variant),
    quantity,
  };

  if (modifierSelections.length > 0 && options?.modifierInputs?.length) {
    line.modifiers = options.modifierInputs;
    line.modifier_key = modifierKey;
    line.modifier_summary = modifierSummary || null;
  }

  return line;
}
