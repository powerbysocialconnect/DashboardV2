"use client";

import { useRouter } from "next/navigation";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { getCardPrice, resolvePrice } from "@/lib/commerce/productUtils";
import { cartLineId } from "@/lib/commerce/cartLine";
import { bagImage, optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";

/** Adds lines to the bag, then shows it: the "Added to bag" panel, or the bag page where the store uses one. */
export function useAddAndShow() {
  const { cartDrawerConfig } = useStorefront();
  const { addItem } = useCart();
  const { openCart } = useUI();
  const router = useRouter();
  const getStoreLink = useStoreLink();
  return (...lines: Parameters<typeof addItem>[0][]) => {
    lines.forEach((line) => addItem(line));
    if (cartDrawerConfig?.cartType === "page") router.push(getStoreLink("/cart"));
    else openCart();
  };
}

/** The bag line for a product and, where it has options, the picked variant. */
export function bagLine(product: any, variant: any | null) {
  const names = variant
    ? optionGroups(product).map((group) => {
        const own = group.values.find((v) => variantsWith(product, { [group.id]: v.id }).some((x: any) => x.id === variant.id));
        return [group.name, own?.value ?? ""];
      })
    : [];
  return {
    id: cartLineId(product.id, variant?.id ?? null),
    product_id: product.id,
    variant_id: variant?.id ?? null,
    variant_name: names.map(([, value]) => value).filter(Boolean).join(" / ") || null,
    variant_selections: Object.fromEntries(names),
    name: product.name,
    price: variant ? resolvePrice(product, variant) : getCardPrice(product).price,
    image: bagImage(product, variant),
    quantity: 1,
  };
}
