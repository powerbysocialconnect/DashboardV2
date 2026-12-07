import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontCatalog, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { getThemeByCode } from "@/lib/themes/registry";
import { isWishlistEnabled } from "@/lib/wishlist/enabled";
import { ThemeShell } from "@/components/themes/ThemeRenderer";
import WishlistView from "./WishlistView";

interface PageProps {
  params: Promise<{ subdomain: string }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client || access.state === "password_locked") return storefrontNoIndex;
  // A shopper's personal list: never index it.
  return { title: `Wishlist — ${access.store.name}`, robots: { index: false, follow: true } };
}

export default async function WishlistPage(props: PageProps) {
  const params = await props.params;
  const access = await getStorefrontRequest(params.subdomain);
  if (!access?.client) return null;
  if (isSiteModeStore(access.store)) notFound();
  const storefront = await getStorefrontCatalog(params.subdomain);
  if (!storefront) notFound();

  const { config, products, categories, headerPages, footerPages } = storefront;
  const themeCode = config.themeConfig?.theme_code || "core";
  if (!isWishlistEnabled(getThemeByCode(themeCode), config.effectiveHomepageLayout)) notFound();

  return (
    <ThemeShell
      themeCode={themeCode}
      settings={config.effectiveThemeSettings}
      sections={config.effectiveHomepageLayout}
      store={config.store}
      products={products}
      categories={categories}
      headerPages={headerPages}
      footerPages={footerPages}
    >
      <WishlistView />
    </ThemeShell>
  );
}
