import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import ThemeRenderer from "@/components/themes/ThemeRenderer";

interface PageProps {
  params: Promise<{ subdomain: string }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  const store = access.store;

  return {
    title: `${store.name}`,
    description: store.description || `Shop at ${store.name}`,
    openGraph: {
      title: store.name,
      description: store.description || `Shop at ${store.name}`,
      type: "website",
    },
  };
}

export default async function StorefrontPage(props: PageProps) {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client) return null;
  const storefront = await getStorefrontCatalog(params.subdomain);
  if (!storefront) notFound();

  const { config, products, categories, headerPages, footerPages } = storefront;

  const themeToUse = config.themeConfig?.theme_code || "core";

  return (
    <ThemeRenderer
      themeCode={themeToUse}
      settings={config.effectiveThemeSettings}
      sections={config.effectiveHomepageLayout}
      sectionOverrides={config.sectionOverrides}
      products={access.isSiteMode ? [] : products}
      store={{
        ...config.store,
        isSiteMode: access.isSiteMode,
        currency: config.store.currency || 'GBP',
      }}
      categories={access.isSiteMode ? [] : categories}
      headerPages={headerPages}
      footerPages={footerPages}
      isSiteMode={access.isSiteMode}
    />
  );
}
