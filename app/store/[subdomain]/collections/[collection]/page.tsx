import { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import { listSaleProducts } from "@/lib/menus/saleCheck";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { isStallStore } from "@/lib/stalls/plans";
import { ThemeShell } from "@/components/themes/ThemeRenderer";
import { PageViewSlot } from "@/components/themes/shared/pageViews";
import { themeDrawsPage } from "@/lib/themes/pageViewThemes";
import { blogIsOpen } from "@/lib/blog/blogRoute";
import { storePathPrefix } from "@/lib/blog/storefrontBlog";
import { loadHomePosts } from "@/lib/blog/loadHomePosts";
import { formatCurrency } from "@/lib/utils";
import { getCardPrice, getProductCardImageSrc, isProductSoldOut } from "@/lib/commerce/productUtils";
import type { Product } from "@/types/database";
import Link from "next/link";
import { productPath } from "@/lib/products/handle";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { StorefrontCardRating } from "@/components/themes/shared/StorefrontCardRating";

interface CollectionPageProps {
  params: Promise<{ subdomain: string; collection: string }>;
  searchParams: Promise<{ page?: string }>;
}

const ITEMS_PER_PAGE = 12;
/** Built-in sale page slug, used when the store has no category with that slug. */
const SALE_SLUG = "sale";

export async function generateMetadata(props: CollectionPageProps): Promise<Metadata> {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  if (isSiteModeStore(access.store)) return { title: "Page Not Found" };

  const collectionName = params.collection === "all" ? "Shop All" : params.collection;
  return {
    title: `${collectionName} — ${access.store.name}`,
    description: `Browse our ${collectionName} collection at ${access.store.name}.`,
  };
}

export default async function CollectionPage(props: CollectionPageProps) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client) return null;
  if (isSiteModeStore(access.store)) notFound();
  if (isStallStore(access.store)) {
    const slug = params.collection.trim();
    if (!slug || slug.toLowerCase() === "all" || slug.toLowerCase() === SALE_SLUG) {
      redirect("/shop");
    }
    const { data: rawCat } = await access.client
      .from("categories")
      .select("id, active")
      .eq("store_id", access.store.id)
      .eq("slug", slug.toLowerCase())
      .maybeSingle();
    if (rawCat && rawCat.active !== false && rawCat.id) {
      redirect(`/shop?cat=${encodeURIComponent(rawCat.id)}`);
    }
    redirect("/shop");
  }
  const storefront = await getStorefrontCatalog(params.subdomain);
  if (!storefront) notFound();
  const supabase = access.client;

  const { config, headerPages, footerPages } = storefront;
  const store = config.store;
  const currentPage = parseInt(searchParams.page || "1") || 1;
  const offset = (currentPage - 1) * ITEMS_PER_PAGE;

  // Fetch paginated products
  let query = supabase
    .from("products")
    .select("*, product_categories!inner(category_id), product_variants(id, stock, active, is_default, price, compare_at_price, sale_price)", { count: "exact" })
    .eq("store_id", store.id)
    .eq("active", true)
    .eq("visibility", "visible")
    .order("created_at", { ascending: false });

  let collectionTitle = "Shop All";
  let saleOnly = false;
  let categoryId: string | null = null;
  if (params.collection !== "all") {
    const { data: rawCategory } = await supabase
      .from("categories")
      .select("id, name, active")
      .eq("store_id", store.id)
      .ilike("slug", params.collection)
      .single();

    const category = rawCategory && rawCategory.active !== false ? rawCategory : null;

    if (category) {
      categoryId = category.id;
      collectionTitle = category.name;
      query = query.eq("product_categories.category_id", category.id);
    } else if (params.collection.toLowerCase() === SALE_SLUG) {
      // Built-in sale page (a store category with the slug "sale" wins): every live product
      // whose compare-at price, or an active variant's, is above its price.
      saleOnly = true;
      collectionTitle = "Sale";
      query = supabase
        .from("products")
        .select("*, product_categories(category_id), product_variants(id, stock, active, is_default, price, compare_at_price, sale_price)")
        .eq("store_id", store.id)
        .eq("active", true)
        .eq("visibility", "visible")
        .order("created_at", { ascending: false });
    } else {
      // If collection slug doesn't exist as a category, return empty or notFound
      return notFound();
    }
  } else {
    // If "all", we still need to join but without the filter, OR we can use a different select
    // To handle "all" without needing product_categories entries (backwards compatibility), 
    // we use a simpler select if collection is "all"
    query = supabase
      .from("products")
      .select("*, product_categories(category_id), product_variants(id, stock, active, is_default, price, compare_at_price, sale_price)", { count: "exact" })
      .eq("store_id", store.id)
      .eq("active", true)
      .eq("visibility", "visible")
      .order("created_at", { ascending: false });
  }

  // A theme with its own collection page filters and sorts the catalogue on screen.
  const themeCode = config.themeConfig?.theme_code || "core";
  if (themeDrawsPage(themeCode, "collection")) {
    let shown = storefront.products;
    if (categoryId) {
      shown = shown.filter((p: any) => p.product_categories?.some((c: any) => c.category_id === categoryId));
    } else if (saleOnly) {
      const refs = await listSaleProducts(supabase, store.id);
      if (refs && refs.length === 0) notFound();
      const onSale = new Set((refs ?? []).map((r) => r.id));
      shown = shown.filter((p) => onSale.has(p.id));
    }
    const posts = (await blogIsOpen(access))
      ? await loadHomePosts(supabase, store.id, config.effectiveHomepageLayout as unknown as Record<string, unknown>[])
      : [];
    return (
      <ThemeShell
        themeCode={themeCode}
        settings={config.effectiveThemeSettings}
        sections={config.effectiveHomepageLayout}
        store={{ ...store, current_plan_name: access.store.current_plan_name, currency: store.currency || "GBP" }}
        products={shown}
        categories={storefront.categories}
        headerPages={headerPages}
        footerPages={footerPages}
        posts={posts}
      >
        <PageViewSlot
          view="collection"
          data={{ slug: params.collection, title: categoryId || saleOnly ? collectionTitle : "", products: shown }}
        />
      </ThemeShell>
    );
  }

  let products: Product[] | null;
  let count: number | null;
  if (saleOnly) {
    // The database finds every discounted product in the whole catalogue (the query API cannot
    // compare two columns, so only rows with a compare-at price are read); this page then loads
    // just its own 12 products by id, newest first like every other collection.
    const refs = await listSaleProducts(supabase, store.id);
    // No real sale: no sale page either (the theme hides the Sale tab in the same case). A failed
    // read is not "no sale": show an empty page instead of a 404.
    if (refs && refs.length === 0) notFound();
    const pageRefs = (refs ?? []).slice(offset, offset + ITEMS_PER_PAGE);
    count = refs ? refs.length : 0;
    if (pageRefs.length === 0) {
      products = [];
    } else {
      const res = await supabase
        .from("products")
        .select("*, product_categories(category_id), product_variants(id, stock, active, is_default, price, compare_at_price, sale_price)")
        .in("id", pageRefs.map((r) => r.id));
      const byId = new Map(((res.data || []) as Product[]).map((p) => [p.id, p]));
      products = pageRefs.map((r) => byId.get(r.id)).filter((p): p is Product => Boolean(p));
    }
  } else {
    const res = await query.range(offset, offset + ITEMS_PER_PAGE - 1);
    products = res.data as Product[] | null;
    count = res.count;
  }

  const totalProducts = count || 0;
  const totalPages = Math.ceil(totalProducts / ITEMS_PER_PAGE);
  const pathPrefix = await storePathPrefix(params.subdomain);

  return (
    <ThemeShell
      themeCode={config.themeConfig?.theme_code || "core"}
      settings={config.effectiveThemeSettings}
      sections={config.effectiveHomepageLayout}
      store={{
        ...store,
        currency: store.currency || "GBP",
      }}
      products={products || []}
      headerPages={headerPages}
      footerPages={footerPages}
    >
      <div className="max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12 py-12 md:py-24">
        {/* Header */}
        <div className="mb-16">
          <h1 className="text-4xl font-black uppercase tracking-tight md:text-6xl text-center">
            {collectionTitle}
          </h1>
          <p className="mt-4 text-center text-gray-400 text-[12px] uppercase tracking-[0.2em]">
            Showing {products?.length || 0} of {totalProducts} Products
          </p>
        </div>

        {/* Product Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 md:gap-x-8 gap-y-16 lg:gap-y-24">
          {products && products.length > 0 ? (
            products.map((product: Product) => (
              <ProductItem key={product.id} product={product} currency={store.currency || "GBP"} pathPrefix={pathPrefix} />
            ))
          ) : (
            <div className="col-span-full py-40 text-center border-t border-black/[0.05]">
              <p className="text-gray-300 font-serif text-2xl italic tracking-wide">
                No products found in this collection.
              </p>
            </div>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-24 flex items-center justify-center gap-8 border-t border-black/[0.05] pt-12">
            {currentPage > 1 ? (
              <Link
                href={`${pathPrefix}/collections/${params.collection}?page=${currentPage - 1}`}
                className="group flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] hover:text-gray-500 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Link>
            ) : (
              <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] text-gray-200 cursor-not-allowed">
                <ChevronLeft className="h-4 w-4" />
                Previous
              </span>
            )}

            <div className="flex items-center gap-4">
              {Array.from({ length: totalPages }).map((_, i) => {
                const pageNum = i + 1;
                const isCurrent = pageNum === currentPage;
                return (
                  <Link
                    key={pageNum}
                    href={`${pathPrefix}/collections/${params.collection}?page=${pageNum}`}
                    className={`text-[11px] font-bold uppercase tracking-[0.15em] transition-colors ${
                      isCurrent ? "text-black border-b-2 border-black pb-1" : "text-gray-300 hover:text-black"
                    }`}
                  >
                    {pageNum}
                  </Link>
                );
              })}
            </div>

            {currentPage < totalPages ? (
              <Link
                href={`${pathPrefix}/collections/${params.collection}?page=${currentPage + 1}`}
                className="group flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] hover:text-gray-500 transition-colors"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Link>
            ) : (
              <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] text-gray-200 cursor-not-allowed">
                Next
                <ChevronRight className="h-4 w-4" />
              </span>
            )}
          </div>
        )}
      </div>
    </ThemeShell>
  );
}

/**
 * Local ProductItem component to match the Core theme aesthetic perfectly.
 */
function ProductItem({ product, currency, pathPrefix }: { product: Product; currency: string; pathPrefix: string }) {
  // The same price the product page and the checkout use (sale price while a sale runs, the
  // default variant's own price), with the old price struck through.
  const { price, wasPrice } = getCardPrice(product);
  const images = (product.image_urls as string[]) || [];
  const mainImage = getProductCardImageSrc(images);
  const hoverImage = images[1] || mainImage;
  const isOutOfStock = isProductSoldOut(product);

  return (
    <div className="relative">
    <WishlistButton productId={product.id} className="absolute right-3 top-3 z-[1]" />
    <Link href={`${pathPrefix}${productPath(product)}`} className="group block">
      <div className="relative aspect-[3/4] overflow-hidden bg-gray-100 mb-6">
        {/* Images */}
        <img
          src={mainImage}
          alt={product.name}
          className={`h-full w-full object-cover transition-transform duration-700 group-hover:scale-105 ${hoverImage !== mainImage ? 'group-hover:opacity-0' : ''}`}
        />
        {hoverImage !== mainImage && (
          <img
            src={hoverImage}
            alt={product.name}
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition-all duration-700 group-hover:scale-105 group-hover:opacity-100"
          />
        )}

        {/* Badges */}
        {isOutOfStock && (
          <div className="absolute top-4 left-4">
            <span className="bg-white px-3 py-1 text-[9px] font-bold uppercase tracking-widest text-black">
              Sold Out
            </span>
          </div>
        )}
      </div>

      <div className="space-y-1">
        <h3 className="text-[13px] font-bold uppercase tracking-tight text-black group-hover:text-gray-600 transition-colors">
          {product.name}
        </h3>
        <p className="text-[12px] text-gray-500 font-medium">
          {formatCurrency(price, currency)}
          {wasPrice !== null ? (
            <s className="ml-2 text-gray-400">{formatCurrency(wasPrice, currency)}</s>
          ) : null}
        </p>
        <StorefrontCardRating productId={product.id} />
      </div>
    </Link>
    </div>
  );
}
