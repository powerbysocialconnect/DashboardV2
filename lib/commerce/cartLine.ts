/**
 * Cart line identity and the request shape sent to the checkout and shipping-quote routes.
 * The same product + variant with different add-on choices is a separate line.
 */
import type { ModifierInput } from "./modifiers";

export interface CartLineLike {
  id?: string;
  product_id: string;
  variant_id?: string | null;
  quantity: number;
  /** Shown price; never sent, only used to notice when the bag was repriced. */
  price?: number;
  modifiers?: ModifierInput[] | null;
  modifier_key?: string | null;
  /** An accepted offer's private token (stores that were stalls). The server checks it and sets the price. */
  offerToken?: string | null;
}

/** FNV-1a, enough to keep line ids short and stable. */
function shortHash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function cartLineId(productId: string, variantId: string | null | undefined, modifierKey?: string | null): string {
  const base = variantId || productId;
  return modifierKey ? `${base}::${shortHash(modifierKey)}` : base;
}

export interface CheckoutItemPayload {
  productId: string;
  variantId: string | null;
  quantity: number;
  modifiers?: ModifierInput[];
  offerToken?: string;
}

export function toCheckoutItem(item: CartLineLike): CheckoutItemPayload {
  const out: CheckoutItemPayload = {
    productId: item.product_id,
    variantId: item.variant_id || null,
    quantity: item.quantity,
  };
  if (Array.isArray(item.modifiers) && item.modifiers.length > 0) {
    out.modifiers = item.modifiers.map((m) => ({ id: m.id, value: m.value }));
  }
  if (item.offerToken) out.offerToken = item.offerToken;
  return out;
}
