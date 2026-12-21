import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontCatalog, getStorefrontRequest, getStorefrontShell, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { ThemeShell } from "@/components/themes/ThemeRenderer";
import StorePageRoute, { generateMetadata as generateSlugMetadata } from "../[slug]/page";

interface ShopPageProps {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<{ preview?: string }>;
}

export async function generateMetadata({ params, searchParams }: ShopPageProps): Promise<Metadata> {
  const { subdomain } = await params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  const shell = await getStorefrontShell(subdomain).catch(() => null);
  const shellStall = (shell?.config.store as { stall?: Record<string, unknown> | null } | undefined)?.stall ?? null;
  if (isSiteModeStore(access.store) || !shellStall) {
    return generateSlugMetadata({
      params: Promise.resolve({ subdomain, slug: "shop" }),
      searchParams,
    });
  }
  return storefrontNoIndex;
}

export default async function ShopAllPage({ params, searchParams }: ShopPageProps) {
  const { subdomain } = await params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  if (access.state === "password_locked") {
    return <p className="p-8 text-center">This store is password protected.</p>;
  }
  if (isSiteModeStore(access.store)) {
    return StorePageRoute({
      params: Promise.resolve({ subdomain, slug: "shop" }),
      searchParams,
    });
  }
  const storefront = await getStorefrontCatalog(subdomain);
  if (!storefront) notFound();

  const { config, products, categories, headerPages, footerPages } = storefront;
  const storeStall = (config.store as { stall?: Record<string, unknown> | null } | undefined)?.stall ?? null;
  if (!storeStall) {
    return StorePageRoute({
      params: Promise.resolve({ subdomain, slug: "shop" }),
      searchParams,
    });
  }

  const themeCode = config.themeConfig?.theme_code || "core";

  return (
    <ThemeShell
      themeCode={themeCode}
      settings={config.effectiveThemeSettings}
      sections={config.effectiveHomepageLayout}
      store={config.store}
      currency={config.store.currency || "GBP"}
      products={products}
      categories={categories}
      headerPages={headerPages}
      footerPages={footerPages}
    >
      <div data-shop-route="true" />
    </ThemeShell>
  );
}
