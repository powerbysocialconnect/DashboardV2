import {
  getStoreCorsHeaders,
  handleHeadlessOptions,
  HEADLESS_READ_CACHE_HEADER,
  headlessJson,
  slugifyProductName,
} from "@/lib/headless/http";
import { headlessDescription } from "@/lib/headless/description";
import { normalizeHeadlessVariants } from "@/lib/headless/variants";
import { getEffectivePrice } from "@/lib/commerce/pricing";
import { assertStorePublic, getHeadlessStoreClient } from "@/lib/headless/storeGate";
import { buildProductPage, loadGlobalFor } from "@/lib/custom-storefront/headless";

export async function OPTIONS(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const storeId = params.id;
  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;
  const supabase = await getHeadlessStoreClient(gate);

  const { searchParams } = new URL(request.url);

  const categoryId = searchParams.get("category_id");
  const q = searchParams.get("q");
  const sort = searchParams.get("sort") || "latest";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "100", 10) || 100));
  const offset = (page - 1) * limit;
  const includeSet = new Set(
    (searchParams.get("include") || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  const includeVariants = includeSet.has("variants");

  const corsHeaders = await getStoreCorsHeaders(request, storeId);

  try {
    const categorySelect = categoryId
      ? "product_categories!inner(category_id,categories(id,name))"
      : "product_categories(category_id,categories(id,name))";

    const variantSelect = includeVariants
      ? "product_option_groups(id,name,position,product_option_values(id,value,position)),product_variants(id,sku,price,compare_at_price,stock,image_url,active,is_default,product_variant_options(option_value_id,product_option_values(id,value,option_group_id)))"
      : "product_variants(price,compare_at_price,stock,active)";

    let query = supabase
      .from("products")
      .select(
        `
        id,name,handle,description,price,compare_at_price,sale_price,sale_starts_at,sale_ends_at,image_urls,stock,active,category,new_arrival,custom_content,
        ${categorySelect},
        ${variantSelect}
      `,
        { count: "exact" }
      )
      .eq("store_id", storeId)
      .eq("active", true);
    // Lists show visible products only; ?ids= (direct lookups such as a wishlist) also allows link-only ones.
    query = searchParams.get("ids") !== null ? query.neq("visibility", "hidden") : query.eq("visibility", "visible");

    if (categoryId) {
      query = query.eq("product_categories.category_id", categoryId);
    }

    // ?ids=a,b,c — fetch specific products (e.g. a shopper's wishlist). UUIDs only, max 100.
    const idsParam = searchParams.get("ids");
    if (idsParam !== null) {
      const ids = Array.from(
        new Set(
          idsParam
            .split(",")
            .map((s) => s.trim())
            .filter((s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s))
        )
      ).slice(0, 100);
      if (ids.length === 0) {
        return headlessJson(
          { products: [], pagination: { total: 0, page, limit, totalPages: 0 } },
          { cacheControl: HEADLESS_READ_CACHE_HEADER, corsHeaders }
        );
      }
      query = query.in("id", ids);
    }

    if (q) {
      const safeQ = q.replace(/[,()%\\]/g, " ").trim();
      if (safeQ) {
        query = query.or(`name.ilike.%${safeQ}%,description.ilike.%${safeQ}%`);
      }
    }

    if (sort === "price_asc") {
      query = query.order("price", { ascending: true });
    } else if (sort === "price_desc") {
      query = query.order("price", { ascending: false });
    } else if (sort === "oldest") {
      query = query.order("created_at", { ascending: true });
    } else {
      query = query.order("created_at", { ascending: false });
    }

    const { data: rawProducts, error, count } = await query.range(offset, offset + limit - 1);

    if (error) {
      console.error("[HEADLESS PRODUCTS ERROR]", error);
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

    const globalContent = await loadGlobalFor(gate.store);
    const pages = new Map<string, Awaited<ReturnType<typeof buildProductPage>>>();
    if (globalContent) {
      for (const p of (rawProducts || []) as any[]) {
        pages.set(p.id, await buildProductPage(gate.store, { id: p.id, price: p.price, compare_at_price: p.compare_at_price, new_arrival: p.new_arrival ?? null, category: p.category ?? null, custom_content: p.custom_content ?? null }, { withRelated: false, globalContent }));
      }
    }

    const now = new Date();
    const products = (rawProducts || []).map((p: any) => {
      const effective = getEffectivePrice(p, now);
      const activeVariants = (p.product_variants || []).filter((v: any) => v.active);
      const has_variants = activeVariants.length > 0;

      const in_stock = has_variants
        ? activeVariants.some((v: any) => v.stock > 0)
        : (p.stock || 0) > 0;

      let price_min = effective.price;
      let price_max = effective.price;

      if (has_variants) {
        const prices = activeVariants.map((v: any) => v.price ?? effective.price);
        price_min = Math.min(...prices);
        price_max = Math.max(...prices);
      }

      const categories = (p.product_categories || [])
        .map((pc: any) => pc.categories)
        .filter((c: any) => c && c.id);

      const base = {
        id: p.id,
        name: p.name,
        slug: p.handle || slugifyProductName(p.name) || p.id,
        handle: p.handle || null,
        ...headlessDescription(p.description),
        // Effective price right now (scheduled sales applied) — the amount checkout charges.
        price: effective.price,
        compare_at_price: effective.wasPrice,
        regular_price: p.price,
        on_sale: effective.onSale,
        sale_ends_at: effective.onSale && p.sale_price != null ? p.sale_ends_at ?? null : null,
        image_urls: p.image_urls,
        primary_image: p.image_urls?.[0] || null,
        stock: p.stock,
        active: p.active,
        has_variants,
        in_stock,
        price_min,
        price_max,
        variant_count: activeVariants.length,
        categories,
        ...(pages.get(p.id) ? { page: pages.get(p.id) } : {}),
      };

      if (!includeVariants) {
        return base;
      }

      const normalizedVariants = normalizeHeadlessVariants(
        p.product_variants,
        p.product_option_groups,
        effective.price,
        effective.wasPrice
      ).map((v) => ({
        id: v.id,
        sku: v.sku,
        price: v.price,
        compare_at_price: v.compare_at_price,
        stock: v.stock,
        image_url: v.image_url,
        is_default: v.is_default,
        option_values: v.option_values,
      }));

      return {
        ...base,
        variants: normalizedVariants,
      };
    });

    return headlessJson(
      {
        products,
        pagination: {
          total: count || 0,
          page,
          limit,
          totalPages: count ? Math.ceil(count / limit) : 0,
        },
      },
      { cacheControl: HEADLESS_READ_CACHE_HEADER, corsHeaders }
    );
  } catch (err) {
    console.error("[HEADLESS PRODUCTS CRITICAL ERROR]", err);
    return headlessJson(
      {
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected error occurred while fetching products.",
        },
      },
      { status: 500, corsHeaders }
    );
  }
}
