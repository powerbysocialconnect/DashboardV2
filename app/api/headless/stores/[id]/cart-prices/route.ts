import { NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { handleHeadlessOptions, HEADLESS_NO_STORE_HEADER, headlessJson } from "@/lib/headless/http";
import { assertStorePublic } from "@/lib/headless/storeGate";
import { buildCheckoutLines, CHECKOUT_PRODUCT_SELECT } from "@/lib/commerce/checkoutLines";
import { evaluateCartDiscount, toCartPriceLines } from "@/lib/commerce/cartPrices";

/**
 * POST { items, discount_code? } → { ok, lines, subtotal, discount }.
 * Current prices for the bag, from the same server pricing the order uses. Lines come back
 * in the order they were sent. One request when the bag, cart or checkout opens.
 */

const BodySchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        variantId: z.string().uuid().optional().nullable(),
        quantity: z.number().int().min(1).max(99).optional().default(1),
        modifiers: z
          .array(z.object({ id: z.string().uuid(), value: z.union([z.string().max(1000), z.boolean()]) }))
          .max(30)
          .optional()
          .nullable(),
      })
    )
    .max(50),
  discount_code: z.string().trim().max(100).optional().nullable(),
});

export async function OPTIONS(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id: storeId } = await props.params;
  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;
  const reply = (body: unknown, status = 200) =>
    headlessJson(body, { status, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders: gate.corsHeaders });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return reply({ error: { code: "BAD_REQUEST", message: "Invalid JSON request body." } }, 400);
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return reply({ error: { code: "BAD_REQUEST", message: parsed.error.issues[0]?.message || "Invalid request." } }, 400);
  }
  const { items, discount_code } = parsed.data;
  if (items.length === 0) return reply({ ok: true, lines: [], subtotal: 0, discount: null });

  try {
    const admin = createAdminClient();
    const productIds = Array.from(new Set(items.map((i) => i.productId)));
    const { data: rows, error } = await admin
      .from("products")
      .select(CHECKOUT_PRODUCT_SELECT)
      .in("id", productIds)
      .eq("store_id", storeId);
    if (error) throw new Error(error.message);

    const built = buildCheckoutLines(items, new Map((rows || []).map((p: any) => [p.id, p])), new Date(), {
      modifiers: "lenient",
    });
    if (!built.ok) {
      return reply({ error: { code: built.code, message: built.message } }, built.status);
    }
    const discount = discount_code ? await evaluateCartDiscount(admin, storeId, discount_code, built.subtotal) : null;
    return reply({ ok: true, lines: toCartPriceLines(built.lines), subtotal: built.subtotal, discount });
  } catch (err) {
    console.error("[headless-cart-prices]", err);
    return reply({ error: { code: "INTERNAL_SERVER_ERROR", message: "Could not check prices." } }, 500);
  }
}
