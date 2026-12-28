/**
 * Store checkout for a store that was a stall: its running stall sales still apply, its downloads are sold
 * and delivered the way the stall did, and a code carried over from the stall gets its Stripe coupon on first use.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import type { CheckoutLine } from "@/lib/commerce/checkoutLines";
import { resolveStallSaleUnitMinor, type StallSaleRow } from "./discounts";
import { getAcceptedOfferByToken, resolveOfferLinePricing } from "./offers";
import { getStallPlanLimits, readStallUpgrade } from "./plans";

export async function loadUpgradedStall(admin: SupabaseClient, storeId: string) {
  const { data, error } = await admin
    .from("stores")
    .select("lane, branding, current_plan_name, stall_upgrade")
    .eq("id", storeId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the store: ${error.code ?? "unknown"}`);
  return readStallUpgrade(data);
}

export type UpgradedLinesResult =
  | { ok: true; lines: CheckoutLine[]; subtotal: number; downloadIds: string[] }
  | { ok: false; status: number; code: string; message: string };

/** Unit prices as the stall pages show them. Other stores get their lines back unchanged. */
export async function applyUpgradedStallLines(
  admin: SupabaseClient,
  storeId: string,
  built: { lines: CheckoutLine[]; subtotal: number }
): Promise<UpgradedLinesResult> {
  const upgraded = await loadUpgradedStall(admin, storeId);
  if (!upgraded) return { ok: true, lines: built.lines, subtotal: built.subtotal, downloadIds: [] };

  const ids = [...new Set(built.lines.map((l) => l.productId))];
  const [products, sales] = await Promise.all([
    admin
      .from("products")
      .select("id, category_id, compare_at_price, item_type, digital_file_path")
      .eq("store_id", storeId)
      .in("id", ids),
    admin.from("stall_sales").select("*").eq("store_id", storeId).eq("is_active", true),
  ]);
  if (products.error || sales.error) throw new Error("Could not read the items for checkout");
  const byId = new Map((products.data ?? []).map((p) => [p.id as string, p]));

  // Downloads were a Stall Pro feature: a file the buyer could not be given is not sold.
  const isDownload = (line: CheckoutLine) => byId.get(line.productId)?.item_type === "digital";
  const undeliverable = built.lines.find(
    (l) => isDownload(l) && !(byId.get(l.productId)?.digital_file_path && getStallPlanLimits(upgraded.plan).allowDigitalDownloads)
  );
  if (undeliverable) {
    return {
      ok: false,
      status: 409,
      code: "PRODUCT_UNAVAILABLE",
      message: `${undeliverable.name} is a download with no file ready yet. Message the seller.`,
    };
  }

  const lines = built.lines.map((line) => {
    const product = byId.get(line.productId);
    const { unitMinor } = resolveStallSaleUnitMinor({
      planName: upgraded.plan,
      productId: line.productId,
      categoryId: (product?.category_id as string | null) ?? null,
      priceMinor: Math.round(line.unitAmount * 100),
      compareAtMinor: product?.compare_at_price ? Math.round(Number(product.compare_at_price) * 100) : null,
      sales: (sales.data ?? []) as StallSaleRow[],
    });
    return { ...line, unitAmount: unitMinor / 100, ...(isDownload(line) ? { requiresShipping: false, weightKg: 0 } : {}) };
  });
  const subtotal = lines.reduce((sum, l) => sum + Math.round(l.unitAmount * 100) * l.quantity, 0) / 100;
  return { ok: true, lines, subtotal, downloadIds: built.lines.filter(isDownload).map((l) => l.productId) };
}

export interface UpgradedOffer {
  offerId: string;
  itemId: string;
  buyerEmail: string | null;
}

export type UpgradedOfferResult =
  | { ok: true; lines: CheckoutLine[]; subtotal: number; offer: UpgradedOffer | null }
  | { ok: false; status: number; code: string; message: string };

/**
 * A price the seller accepted while this was a stall can still be paid once. The token is the buyer's private
 * chat link; store, item, option and expiry are checked here. `items` and `lines` are in the same order.
 */
export async function applyUpgradedOffer(
  admin: SupabaseClient,
  storeId: string,
  items: Array<{ offerToken?: string | null }>,
  built: { lines: CheckoutLine[]; subtotal: number }
): Promise<UpgradedOfferResult> {
  const unchanged = { ok: true as const, lines: built.lines, subtotal: built.subtotal, offer: null };
  const offered = items.flatMap((item, index) => (item.offerToken?.trim() ? [{ index, token: item.offerToken.trim() }] : []));
  if (offered.length === 0 || !(await loadUpgradedStall(admin, storeId))) return unchanged;
  if (offered.length > 1) {
    return {
      ok: false,
      status: 400,
      code: "ONE_OFFER_PER_ORDER",
      message: "You can use one accepted offer per order. Remove one of them and check out again.",
    };
  }

  const { index, token } = offered[0];
  const line = built.lines[index];
  const offer = await getAcceptedOfferByToken(admin, { storeId, itemId: line.productId, token });
  if (!offer || (offer.variantId ?? null) !== line.variantId || !(offer.pricePence > 0) || !(Date.parse(offer.expiresAt) > Date.now())) {
    return {
      ok: false,
      status: 409,
      code: "OFFER_UNAVAILABLE",
      message: `Your accepted offer for ${line.name} has expired or has already been used. Remove it from your bag and add it again to pay the normal price.`,
    };
  }

  const priced = resolveOfferLinePricing(Math.round(line.unitAmount * 100), offer.pricePence);
  const lines = built.lines.map((l, i) => (i === index ? { ...l, unitAmount: priced.unitMinor / 100, quantity: priced.quantity } : l));
  const subtotal = lines.reduce((sum, l) => sum + Math.round(l.unitAmount * 100) * l.quantity, 0) / 100;
  return { ok: true, lines, subtotal, offer: { offerId: offer.offerId, itemId: line.productId, buyerEmail: offer.buyerEmail } };
}

/** The coupon for a copied stall code, made once on the store's own Stripe account and saved. */
export async function couponForUpgradedCode(
  admin: SupabaseClient,
  stripe: Pick<Stripe, "coupons">,
  input: { storeId: string; discountId: string; type: string; value: number; currency: string; stripeAccount: string }
): Promise<string | null> {
  if (input.type !== "percentage" && input.type !== "fixed") return null;
  if (!(input.value > 0) || !(await loadUpgradedStall(admin, input.storeId))) return null;
  const coupon = await stripe.coupons.create(
    {
      duration: "once",
      ...(input.type === "percentage"
        ? { percent_off: input.value }
        : { amount_off: Math.round(input.value * 100), currency: input.currency }),
    },
    { stripeAccount: input.stripeAccount, idempotencyKey: `discount-coupon-${input.discountId}-${input.type}-${input.value}` }
  );
  const { error } = await admin
    .from("discounts")
    .update({ stripe_coupon_id: coupon.id })
    .eq("id", input.discountId)
    .eq("store_id", input.storeId);
  if (error) console.error("[upgraded-stall] could not save the coupon", input.discountId, error.code);
  return coupon.id;
}

/**
 * Count one paid use of a discount code on a store that was a stall, so the limit the owner set on
 * their stall code keeps working. Ordinary stores are left as they were.
 */
export async function countUpgradedCodeUse(admin: SupabaseClient, storeId: string, code: string): Promise<void> {
  if (!(await loadUpgradedStall(admin, storeId))) return;
  // Two orders can be paid at once: only write over the number that was read, and read again if it moved.
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await admin
      .from("discounts")
      .select("id, uses_count")
      .eq("store_id", storeId)
      .eq("code", code.trim().toUpperCase())
      .maybeSingle();
    if (error) throw new Error(`Could not read the discount code: ${error.code ?? "unknown"}`);
    if (!data) return;
    const next = (data.uses_count ?? 0) + 1;
    let update = admin.from("discounts").update({ uses_count: next }).eq("id", data.id).eq("store_id", storeId);
    update = data.uses_count == null ? update.is("uses_count", null) : update.eq("uses_count", data.uses_count);
    const written = await update.select("id");
    if (written.error) throw new Error(`Could not count the discount code: ${written.error.code ?? "unknown"}`);
    if (written.data?.length) return;
  }
  throw new Error("The discount code kept changing while it was counted");
}
