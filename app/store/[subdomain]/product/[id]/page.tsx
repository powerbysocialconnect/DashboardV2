import { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { isUuid, productPath } from "@/lib/products/handle";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { getContentSchema } from "@/lib/custom-storefront/registry";
import { loadGlobalContent } from "@/lib/custom-storefront/server";
import { createAdminClient } from "@/lib/supabase/server";
import { ThemeShell } from "@/components/themes/ThemeRenderer";
import ProductDetailView from "./ProductDetailView";

interface PageProps {
  params: Promise<{ subdomain: string; id: string }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  if (isSiteModeStore(access.store)) return { title: "Product Not Found" };
  const { client: supabase, store } = access;

  const { data: product } = await supabase
    .from("products")
    .select("id, handle, name, description, meta_title, meta_description, image_urls")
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
  const description =
    product.meta_description || product.description || `${product.name} - Shop at ${store.name}`;

  return {
    title: product.meta_title || `${product.name} | ${store.name}`,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: product.name,
      description: product.description || undefined,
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
  const storefront = await getStorefrontCatalog(params.subdomain);
  if (!storefront) notFound();
  const supabase = access.client;

  const { config, products, categories, headerPages, footerPages } = storefront;
  const store = config.store;

  const { data: product } = await supabase
    .from("products")
    .select(`
      *,
      categories(name),
      product_categories(categories(name)),
      product_option_groups(
        id,
        name,
        position,
        product_option_values(id, value)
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
        is_default,
        product_variant_options(
          option_value_id,
          product_option_values(id, value, option_group_id)
        )
      ),
      product_modifiers(id, kind, label, help_text, required, max_length, price_delta, options, position)
    `)
    .eq(isUuid(params.id) ? "id" : "handle", params.id.toLowerCase())
    .eq("store_id", store.id)
    .eq("active", true)
    .neq("visibility", "hidden")
    .maybeSingle();

  if (!product) notFound();

  // Old /product/<uuid> links (carts, emails, bookmarks) move to the readable URL.
  if (isUuid(params.id) && product.handle) {
    // On a store's own host the proxy rewrites "/product/..." and sets x-store-pathname.
    const onStoreHost = Boolean((await headers()).get("x-store-pathname"));
    permanentRedirect(`${onStoreHost ? "" : `/store/${params.subdomain}`}${productPath(product)}`);
  }

  const storeCustomContent = getContentSchema(store)
    ? await loadGlobalContent(createAdminClient(), store.id)
    : null;

  const themeCode = config.themeConfig?.theme_code || "core";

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
    >
      <ProductDetailView
        product={product}
        store={store}
        subdomain={params.subdomain}
        storeCustomContent={storeCustomContent}
      />
    </ThemeShell>
  );
}
