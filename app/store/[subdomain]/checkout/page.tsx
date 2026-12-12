import { notFound } from "next/navigation";
import { getStorefrontCatalog, getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import CheckoutPageClient from "./CheckoutPageClient";

export default async function CheckoutPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const subdomain = (await params).subdomain;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  if (access.state === "password_locked") {
    return <p className="p-8 text-center">Checkout is unavailable while this store is password protected.</p>;
  }
  if (isSiteModeStore(access.store)) {
    notFound();
  }

  // Same catalog read the other storefront pages use, so the theme gets the owner's
  // settings, sections and header/footer pages, not just the theme name.
  const storefront = await getStorefrontCatalog(subdomain);
  const config = storefront?.config;
  const shell = {
    themeCode: config?.themeConfig?.theme_code || "core",
    settings: config?.effectiveThemeSettings,
    sections: config?.effectiveHomepageLayout,
    headerPages: storefront?.headerPages ?? [],
    footerPages: storefront?.footerPages ?? [],
  };
  return <CheckoutPageClient shell={shell} />;
}
