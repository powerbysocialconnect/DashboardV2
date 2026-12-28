import { NextRequest } from "next/server";
import {
  getStoreCorsHeaders,
  handleHeadlessOptions,
  HEADLESS_READ_CACHE_HEADER,
  headlessJson,
  slugifyProductName,
} from "@/lib/headless/http";
import { headlessDescription } from "@/lib/headless/description";
import { normalizeHeadlessVariants, pruneOptionGroups } from "@/lib/headless/variants";
import { assertStorePublic, getHeadlessStoreClient } from "@/lib/headless/storeGate";
import { buildProductPage } from "@/lib/custom-storefront/headless";
import { getEffectivePrice } from "@/lib/commerce/pricing";

export async function OPTIONS(
  request: NextRequest,
  props: { params: Promise<{ id: string; productId: string }> }
) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

const PRODUCT_DETAIL_SELECT =
  "id,name,handle,description,price,compare_at_price,sale_price,sale_starts_at,sale_ends_at,image_urls,stock,active,visibility,category,new_arrival,custom_content,product_option_groups(id,name,position,product_option_values(id,value,position)),product_variants(id,sku,price,compare_at_price,stock,image_url,active,is_default,product_variant_options(option_value_id,product_option_values(id,value,option_group_id)))";

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string; productId: string }> }
) {
  const params = await props.params;
  const storeId = params.id;
  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;
  const supabase = await getHeadlessStoreClient(gate);

  const productIdOrSlug = decodeURIComponent(params.productId);
  const corsHeaders = await getStoreCorsHeaders(request, storeId);

  try {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      productIdOrSlug
    );

    let resolvedId: string | null = isUuid ? productIdOrSlug : null;

    if (!resolvedId) {
      // Readable URL handle first (unique per store).
      const { data: byHandle } = await supabase
        .from("products")
        .select("id")
        .eq("store_id", storeId)
        .eq("handle", productIdOrSlug.toLowerCase())
        .eq("active", true)
        .neq("visibility", "hidden")
        .maybeSingle();
      resolvedId = byHandle?.id ?? null;
    }

    if (!resolvedId) {
      // Legacy: slugified name, then exact name match.
      const { data: candidates, error: listError } = await supabase
        .from("products")
        .select("id,name")
        .eq("store_id", storeId)
        .eq("active", true)
        .neq("visibility", "hidden");

      if (listError) {
        console.error("[HEADLESS SINGLE PRODUCT LOOKUP ERROR]", listError);
        return headlessJson(
          {
            error: {
              code: "DATABASE_ERROR",
              message: listError.message,
            },
          },
          { status: 400, corsHeaders }
        );
      }

      const targetSlug = productIdOrSlug.toLowerCase();
      const slugMatch = (candidates || []).find(
        (c) => slugifyProductName(c.name) === targetSlug
      );
      const nameMatch =
        slugMatch ||
        (candidates || []).find(
          (c) => c.name?.toLowerCase() === productIdOrSlug.toLowerCase()
        );

      resolvedId = nameMatch?.id ?? null;
    }

    if (!resolvedId) {
      return headlessJson(
        {
          error: {
            code: "NOT_FOUND",
            message: "Product not found",
          },
        },
        { status: 404, corsHeaders }
      );
    }

    const { data: rawProduct, error } = await supabase
      .from("products")
      .select(PRODUCT_DETAIL_SELECT)
      .eq("store_id", storeId)
      .eq("active", true)
      .neq("visibility", "hidden")
      .eq("id", resolvedId)
      .maybeSingle();

    if (error) {
      console.error("[HEADLESS SINGLE PRODUCT ERROR]", error);
      return headlessJson(
        {
          error: {
            code: "DATABASE_ERROR",
            message: error.message,
            details: error.details,
            hint: error.hint,
          },
        },
        { status: 400, corsHeaders }
      );
    }

    if (!rawProduct) {
      return headlessJson(
        {
          error: {
            code: "NOT_FOUND",
            message: "Product not found",
          },
        },
        { status: 404, corsHeaders }
      );
    }

    const activeVariants = (rawProduct.product_variants || []).filter((v: any) => v.active);
    const has_variants = activeVariants.length > 0;
    const in_stock = has_variants
      ? activeVariants.some((v: any) => v.stock > 0)
      : (rawProduct.stock || 0) > 0;

    const prunedOptionGroups = pruneOptionGroups(rawProduct.product_option_groups, activeVariants);
    const effective = getEffectivePrice(rawProduct as any, new Date());
    // Variants without their own price inherit the product's effective (sale-aware) price.
    const normalizedVariants = normalizeHeadlessVariants(
      rawProduct.product_variants,
      rawProduct.product_option_groups,
      effective.price,
      effective.wasPrice
    );

    let price_min = effective.price;
    let price_max = effective.price;
    if (has_variants) {
      const prices = normalizedVariants.map((v) => v.price);
      price_min = Math.min(...prices);
      price_max = Math.max(...prices);
    }

    const page = await buildProductPage(
      gate.store,
      {
        id: rawProduct.id,
        price: rawProduct.price,
        compare_at_price: rawProduct.compare_at_price,
        new_arrival: rawProduct.new_arrival ?? null,
        category: rawProduct.category ?? null,
        custom_content: (rawProduct.custom_content as Record<string, unknown> | null) ?? null,
      },
      { withRelated: true }
    );

    const product = {
      id: rawProduct.id,
      name: rawProduct.name,
      slug: (rawProduct as any).handle || slugifyProductName(rawProduct.name) || rawProduct.id,
      handle: (rawProduct as any).handle || null,
      ...headlessDescription(rawProduct.description),
      // Effective price right now (scheduled sales applied) — the amount checkout charges.
      price: effective.price,
      compare_at_price: effective.wasPrice,
      regular_price: rawProduct.price,
      on_sale: effective.onSale,
      image_urls: rawProduct.image_urls,
      stock: rawProduct.stock,
      active: rawProduct.active,
      has_variants,
      in_stock,
      price_min,
      price_max,
      product_option_groups: prunedOptionGroups,
      product_variants: normalizedVariants,
      default_variant_id:
        normalizedVariants.find((v) => v.is_default)?.id || normalizedVariants[0]?.id || null,
      ...(page ? { page } : {}),
      _deprecated:
        "Legacy JSON fields (colors, sizes, variants) are deprecated. Use product_option_groups and product_variants relational fields.",
    };

    return headlessJson({ product }, { cacheControl: HEADLESS_READ_CACHE_HEADER, corsHeaders });
  } catch (err) {
    console.error(`[HEADLESS SINGLE PRODUCT ERROR]`, err);
    return headlessJson(
      {
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected error occurred",
        },
      },
      { status: 500, corsHeaders }
    );
  }
}
