import { ShopReportLink } from "@/components/storefront/ShopReport";
import { getThemeLane } from "@/lib/billing/plans";
import { withDemoImages } from "@/lib/products/demoImages";
import type { PublicStallInfo } from "@/lib/stalls/publicStall";
import { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { isUuid, productPath } from "@/lib/products/handle";
import { STORE_TABS_SELECT, TAB_OVERRIDES_SELECT } from "@/lib/products/resolveTabs";
import { htmlToPlainText } from "@/lib/products/sanitizeProductHtml";
import { blogIsOpen } from "@/lib/blog/blogRoute";
import { loadHomePosts } from "@/lib/blog/loadHomePosts";
import { themeDrawsPage } from "@/lib/themes/pageViewThemes";
import { lookupStoreRedirect } from "@/lib/imports/resolveStoreRedirect";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { getContentSchema } from "@/lib/custom-storefront/registry";
import { loadGlobalContent } from "@/lib/custom-storefront/server";
import { createAdminClient } from "@/lib/supabase/server";
import { ThemeShell } from "@/components/themes/ThemeRenderer";
import { STALL_THEME_CODES } from "@/lib/billing/plans";
import { toStallItem } from "@/lib/stalls/item";
import { stallCardPostageMajor } from "@/lib/stalls/shipping";
import { StallItemPage } from "@/components/themes/stall-kit/StallItemPage";
import { getAcceptedOfferByToken } from "@/lib/stalls/offers";
import ProductDetailView from "./ProductDetailView";

interface PageProps {
  params: Promise<{ subdomain: string; id: string }>;
  searchParams?: Promise<{ offer?: string | string[] }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  if (isSiteModeStore(access.store)) return { title: "Product Not Found" };
  const { client: supabase, store } = access;

  const { data: product } = await supabase
    .from("products")
    .select("id, handle, name, description, meta_title, meta_description, image_urls, is_demo")
    .eq(isUuid(params.id) ? "id" : "handle", params.id.toLowerCase())
    .eq("store_id", store.id)
    .eq("active", true)
    .neq("visibility", "hidden")
    .maybeSingle();

  if (!product) return { title: "Product Not Found" };

  const origin = await getPrimaryStoreOrigin(supabase, {
    id: store.id,
    subdomain: params.subdomain,
  });
  const canonicalUrl = `${origin}${productPath(product)}`;
  const plainDescription = htmlToPlainText(product.description).slice(0, 300);
  const description =
    product.meta_description || plainDescription || `${product.name} - Shop at ${store.name}`;

  return {
    title: product.meta_title || `${product.name} | ${store.name}`,
    description,
    ...((product as { is_demo?: boolean }).is_demo ? { robots: { index: false, follow: false } } : {}),
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: product.name,
      description: product.meta_description || plainDescription || undefined,
      url: canonicalUrl,
      images: product.image_urls?.[0] ? [product.image_urls[0]] : undefined,
    },
  };
}

export default async function ProductPage(props: PageProps) {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client) return null;
  if (isSiteModeStore(access.store)) notFound();
  const supabase = access.client;
  const storeId = access.store.id;

  // Run catalog, product, store tabs, and searchParams reads in parallel (all independent).
  const [storefront, productRes, storeTabsRes, resolvedSearchParams] = await Promise.all([
    getStorefrontCatalog(params.subdomain),
    supabase
      .from("products")
      .select(`
        *,
        categories(name),
        product_categories(categories(name)),
        product_option_groups(
          id,
          name,
          position,
          product_option_values(id, value, position)
        ),
        product_variants(
          id,
          sku,
          price,
          compare_at_price,
          sale_price,
          weight,
          stock,
          image_url,
          active,
          position,
          is_default,
          product_variant_options(
            option_value_id,
            product_option_values(id, value, option_group_id)
          )
        ),
        product_modifiers(id, kind, label, help_text, required, max_length, price_delta, options, position),
        product_tab_overrides(${TAB_OVERRIDES_SELECT})
      `)
      .eq(isUuid(params.id) ? "id" : "handle", params.id.toLowerCase())
      .eq("store_id", storeId)
      .eq("active", true)
      .neq("visibility", "hidden")
      .maybeSingle(),
    supabase
      .from("store_product_tabs")
      .select(STORE_TABS_SELECT)
      .eq("store_id", storeId)
      .eq("enabled", true)
      .order("position", { ascending: true }),
    props.searchParams ? props.searchParams : Promise.resolve({} as { offer?: string | string[] }),
  ]);

  if (!storefront) notFound();
  const { config, products, categories, headerPages, footerPages } = storefront;
  const store = config.store;
  const { data: product, error: productError } = productRes;

  // A read error (for example a Postgres statement timeout) is not a missing product: throw so the error page can retry.
  if (productError) throw productError;

  if (!product) {
    const redirectTo = await lookupStoreRedirect(supabase, store.id, `/product/${params.id}`);
    if (redirectTo) {
      const onStoreHost = Boolean((await headers()).get("x-store-pathname"));
      permanentRedirect(`${onStoreHost ? "" : `/store/${params.subdomain}`}${redirectTo}`);
    }
    notFound();
  }

  // Old /product/<uuid> links (carts, emails, bookmarks) move to the readable URL.
  if (isUuid(params.id) && product.handle) {
    // On a store's own host the proxy rewrites "/product/..." and sets x-store-pathname.
    const onStoreHost = Boolean((await headers()).get("x-store-pathname"));
    permanentRedirect(`${onStoreHost ? "" : `/store/${params.subdomain}`}${productPath(product)}`);
  }

  const storeTabs = storeTabsRes.data;
  const themeCode = config.themeConfig?.theme_code || "core";

  if (STALL_THEME_CODES.has(themeCode)) {
    const [hdrs, accepted] = await Promise.all([
      headers(),
      typeof resolvedSearchParams?.offer === "string"
        ? getAcceptedOfferByToken(createAdminClient(), {
            storeId: store.id,
            itemId: product.id,
            token: resolvedSearchParams.offer,
          })
        : Promise.resolve(null),
    ]);
    const onStoreHost = Boolean(hdrs.get("x-store-pathname"));
    const prefix = onStoreHost ? "" : `/store/${params.subdomain}`;

    const names = new Map(categories.map((c) => [String(c.id), c.name]));
    // Pro stall sales that are on right now: the same prices as the home page and checkout.
    const liveStall = (store as unknown as { stall?: PublicStallInfo | null }).stall ?? null;
    const saleContext =
      liveStall && liveStall.sales.length > 0 ? { sales: liveStall.sales, asOf: liveStall.salesAsOf } : undefined;
    const otherProducts = products
      .filter((p) => p.id !== product.id)
      // Available items first; sold ones only fill gaps.
      .sort((a, b) => Number(Number(a.stock ?? 1) <= 0) - Number(Number(b.stock ?? 1) <= 0))
      .slice(0, 3)
      .map((p) => {
        const i = toStallItem(p, names, saleContext, liveStall);
        return {
          id: p.id,
          title: p.name,
          image: i.photos[0] ?? "",
          href: `${prefix}${productPath(p)}`,
          price: i.pricePounds,
          postage: stallCardPostageMajor(i, liveStall?.shipping),
          was: i.wasPounds,
          digital: i.digital,
          ...(i.sale ? { sale: i.sale } : {}),
          ...(i.priceFrom ? { from: true } : {}),
        };
      });

    const offer = resolvedSearchParams?.offer;
    const acceptedOffer =
      accepted && typeof offer === "string"
        ? { pricePence: accepted.pricePence, expiresAt: accepted.expiresAt, token: offer, variantId: accepted.variantId }
        : null;

    return (
      <ThemeShell
        themeCode={themeCode}
        settings={config.effectiveThemeSettings}
        sections={config.effectiveHomepageLayout}
        store={store}
        products={products}
        categories={categories}
        headerPages={headerPages}
        footerPages={footerPages}
        posts={[]}
        acceptedOffer={acceptedOffer}
      >
        <StallItemPage
          item={toStallItem(product, names, saleContext, liveStall)}
          moreItems={otherProducts}
          acceptedOffer={acceptedOffer}
        />
      </ThemeShell>
    );
  }

  // Non-stall product page: load global custom content and optional blog posts in parallel.
  const adminClient = createAdminClient();
  const [storeCustomContent, posts] = await Promise.all([
    getContentSchema(store) ? loadGlobalContent(adminClient, store.id) : Promise.resolve(null),
    themeDrawsPage(themeCode, "product")
      ? blogIsOpen(access).then((open) =>
          open
            ? loadHomePosts(adminClient, store.id, config.effectiveHomepageLayout as unknown as Record<string, unknown>[])
            : []
        )
      : Promise.resolve([]),
  ]);

  return (
    <ThemeShell
      themeCode={themeCode}
      settings={config.effectiveThemeSettings}
      sections={config.effectiveHomepageLayout}
      store={{ ...store, current_plan_name: access.store.current_plan_name }}
      products={products}
      categories={categories}
      headerPages={headerPages}
      footerPages={footerPages}
      posts={posts}
    >
      <ProductDetailView
        product={withDemoImages(product)}
        store={store}
        subdomain={params.subdomain}
        storeCustomContent={storeCustomContent}
        storeTabs={(storeTabs as any[] | null) ?? null}
      />
      {getThemeLane(themeCode) !== "stall" ? <ShopReportLink productId={product.id} /> : null}
    </ThemeShell>
  );
}
