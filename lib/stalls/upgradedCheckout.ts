/**
 * Store checkout for a store that was a stall: its running stall sales still apply, a download it cannot
 * deliver is not sold, and a code carried over from the stall gets its Stripe coupon on first use.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import type { CheckoutLine } from "@/lib/commerce/checkoutLines";
import { resolveStallSaleUnitMinor, type StallSaleRow } from "./discounts";
import { readStallUpgrade } from "./plans";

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
  | { ok: true; lines: CheckoutLine[]; subtotal: number }
  | { ok: false; status: number; code: string; message: string };

/** Unit prices as the stall pages show them. Other stores get their lines back unchanged. */
export async function applyUpgradedStallLines(
  admin: SupabaseClient,
  storeId: string,
  built: { lines: CheckoutLine[]; subtotal: number }
): Promise<UpgradedLinesResult> {
  const upgraded = await loadUpgradedStall(admin, storeId);
  if (!upgraded) return { ok: true, lines: built.lines, subtotal: built.subtotal };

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

  const download = built.lines.find((l) => {
    const p = byId.get(l.productId);
    return p?.item_type === "digital" && p.digital_file_path;
  });
  if (download) {
    return {
      ok: false,
      status: 409,
      code: "PRODUCT_UNAVAILABLE",
      message: `${download.name} is a download and can't be bought online right now. Message the seller.`,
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
    return { ...line, unitAmount: unitMinor / 100 };
  });
  const subtotal = lines.reduce((sum, l) => sum + Math.round(l.unitAmount * 100) * l.quantity, 0) / 100;
  return { ok: true, lines, subtotal };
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
