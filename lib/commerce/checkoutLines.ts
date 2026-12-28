/**
 * Server-side checkout lines. Every amount comes from the database row and the
 * shared pricing rules; nothing the client sends about price is used.
 */
import { getEffectivePrice } from "./pricing";
import { isPurchasable, isViewable } from "./eligibility";
import { MODIFIER_SELECT, resolveModifiers, type ModifierInput, type ModifierSelection } from "./modifiers";

export interface CheckoutItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
  /** Shopper's add-on choices; priced on the server from product_modifiers. */
  modifiers?: ModifierInput[] | null;
}

export interface CheckoutLine {
  productId: string;
  variantId: string | null;
  name: string;
  image: string | null;
  /** Unit price in major units (e.g. 30.00), modifiers included. */
  unitAmount: number;
  modifiers: ModifierSelection[];
  quantity: number;
  requiresShipping: boolean;
  weightKg: number;
}

import { DEMO_ITEM_ERROR_CODE, DEMO_ITEM_PURCHASE_ERROR } from "./demoGuard";

export type CheckoutLinesResult =
  | { ok: true; lines: CheckoutLine[]; subtotal: number; needsShipping: boolean }
  | { ok: false; status: number; code: string; message: string };

/** Columns the checkout route must select for buildCheckoutLines. */
export const CHECKOUT_PRODUCT_SELECT = `
  id, name, price, compare_at_price, sale_price, sale_starts_at, sale_ends_at,
  image_urls, stock, status, visibility, active, track_inventory, inventory_policy,
  requires_shipping, product_type, weight, shipping_profile_id, is_demo,
  product_variants(
    id, sku, price, compare_at_price, sale_price, weight, stock, image_url, active,
    product_variant_options(product_option_values(value, product_option_groups(name)))
  ),
  ${MODIFIER_SELECT}
`;

function variantLabel(product: any, variant: any): string {
  const options = (variant.product_variant_options || [])
    .map((vo: any) => {
      const ov = Array.isArray(vo?.product_option_values) ? vo.product_option_values[0] : vo?.product_option_values;
      return ov?.value;
    })
    .filter(Boolean);
  if (options.length > 0) return `${product.name} - ${options.join(" / ")}`;
  if (variant.sku) return `${product.name} (${variant.sku})`;
  return product.name;
}

function fail(status: number, code: string, message: string): CheckoutLinesResult {
  return { ok: false, status, code, message };
}

export function buildCheckoutLines(
  items: CheckoutItemInput[],
  productsById: Map<string, any>,
  now: Date,
  opts: { modifiers?: "strict" | "lenient" } = {}
): CheckoutLinesResult {
  const lines: CheckoutLine[] = [];
  const requestedByStockKey = new Map<string, number>();
  let needsShipping = false;

  for (const item of items) {
    const product = productsById.get(item.productId);
    if (!product) {
      return fail(404, "PRODUCT_NOT_FOUND", "One item in your bag is no longer available. Remove it to continue.");
    }
    if (product.is_demo === true) {
      return fail(400, DEMO_ITEM_ERROR_CODE, DEMO_ITEM_PURCHASE_ERROR);
    }
    if (!isViewable(product)) {
      return fail(409, "PRODUCT_UNAVAILABLE", `${product.name} is no longer available.`);
    }

    let variant: any = null;
    if (item.variantId) {
      variant = (product.product_variants || []).find((v: any) => v.id === item.variantId) || null;
      if (!variant) {
        return fail(404, "VARIANT_NOT_FOUND", `That option of ${product.name} was not found.`);
      }
      if (variant.active === false) {
        return fail(409, "PRODUCT_UNAVAILABLE", `${variantLabel(product, variant)} is no longer available.`);
      }
    }

    const displayName = variant ? variantLabel(product, variant) : product.name;

    // Stock: variants hold their own stock; the same item in several lines adds up.
    const stockKey = variant ? `v:${variant.id}` : `p:${product.id}`;
    const totalQty = (requestedByStockKey.get(stockKey) ?? 0) + item.quantity;
    requestedByStockKey.set(stockKey, totalQty);
    const stockRow = {
      ...product,
      stock: variant ? variant.stock ?? 0 : product.stock ?? 0,
    };
    if (!isPurchasable(stockRow, totalQty)) {
      const available = Math.max(0, stockRow.stock ?? 0);
      return fail(400, "OUT_OF_STOCK", `Not enough stock for ${displayName}. Available: ${available}`);
    }

    const priceInput =
      variant && variant.price !== null && variant.price !== undefined
        ? {
            price: variant.price,
            compare_at_price: variant.compare_at_price ?? product.compare_at_price ?? null,
            sale_price: variant.sale_price ?? null,
            sale_starts_at: product.sale_starts_at ?? null,
            sale_ends_at: product.sale_ends_at ?? null,
          }
        : product;
    let mods = resolveModifiers(product.product_modifiers || [], item.modifiers);
    if (!mods.ok && opts.modifiers === "lenient") {
      // Shipping quotes run before the shopper has filled every field; price what is valid so far.
      mods = { ok: true, selections: [], total: 0, key: "" };
    }
    if (!mods.ok) {
      return fail(422, mods.code, `${product.name}: ${mods.message}`);
    }
    const unitAmount = Math.round((getEffectivePrice(priceInput, now).price + mods.total) * 100) / 100;

    const requiresShipping = product.product_type !== "digital" && product.requires_shipping !== false;
    if (requiresShipping) needsShipping = true;

    lines.push({
      productId: product.id,
      variantId: variant?.id ?? null,
      name: displayName,
      image: variant?.image_url || product.image_urls?.[0] || null,
      unitAmount,
      modifiers: mods.selections,
      quantity: item.quantity,
      requiresShipping,
      weightKg: Number(variant?.weight ?? product.weight ?? 0) || 0,
    });
  }

  const subtotal = Math.round(lines.reduce((sum, l) => sum + Math.round(l.unitAmount * 100) * l.quantity, 0)) / 100;
  return { ok: true, lines, subtotal, needsShipping };
}
