import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { lookupStoreRedirect } from "@/lib/imports/resolveStoreRedirect";
import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";

interface CatchAllProps {
  params: Promise<{ subdomain: string; slug: string; rest: string[] }>;
}

/**
 * Handles legacy multi-segment storefront paths from imported stores
 * (e.g. Shopify `/products/<handle>` or Wix `/product-page/<handle>`)
 * by looking up `store_redirects` before returning 404.
 */
export default async function StoreRedirectCatchAllPage(props: CatchAllProps) {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client) notFound();

  const fromPath = `/${[params.slug, ...params.rest].join("/")}`;
  const redirectTo = await lookupStoreRedirect(access.client, access.store.id, fromPath);
  if (redirectTo) {
    const onStoreHost = Boolean((await headers()).get("x-store-pathname"));
    permanentRedirect(`${onStoreHost ? "" : `/store/${params.subdomain}`}${redirectTo}`);
  }

  // Legacy `/pages/<slug>` links saved before page URLs normalized to `/<slug>`
  if (params.slug === "pages" && params.rest.length === 1 && params.rest[0]) {
    const onStoreHost = Boolean((await headers()).get("x-store-pathname"));
    permanentRedirect(`${onStoreHost ? "" : `/store/${params.subdomain}`}/${params.rest[0]}`);
  }

  notFound();
}
