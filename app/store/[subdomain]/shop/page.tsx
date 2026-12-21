import { notFound } from "next/navigation";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { ThemeShell } from "@/components/themes/ThemeRenderer";

export const metadata = storefrontNoIndex;

export default async function ShopAllPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  if (access.state === "password_locked") {
    return <p className="p-8 text-center">This store is password protected.</p>;
  }
  if (isSiteModeStore(access.store)) {
    notFound();
  }
  const storefront = await getStorefrontCatalog(subdomain);
  if (!storefront) notFound();

  const { config, products, categories, headerPages, footerPages } = storefront;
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
