import { notFound, redirect } from "next/navigation";
import { getStorefrontRequest, getStorefrontShell } from "@/lib/storefront/storefrontRequest";
import { storePathPrefix } from "@/lib/blog/storefrontBlog";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import CheckoutPageClient from "./CheckoutPageClient";

/**
 * The bag (drawer or cart page) goes straight to Stripe, which collects name, email, phone and
 * address. This page opens only for a store whose plan includes it (Pro, Custom) and whose owner
 * turned on "Use a checkout page before Stripe". The server decides, from the plan and the setting
 * together (checkoutPageActive in the shell settings), so a store that moves down a plan lands on
 * the cart page again by itself. Everyone else is redirected to the cart page with the bag intact.
 */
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

  // Shell only (theme, settings, sections, header/footer pages). Does not count as a
  // storefront page view and does not load the product list.
  const storefront = await getStorefrontShell(subdomain);
  const config = storefront?.config;
  const settings = config?.effectiveThemeSettings as (Record<string, unknown> | undefined);
  if (settings?.checkoutPageActive !== true) {
    redirect(`${await storePathPrefix(subdomain)}/cart`);
  }

  const shell = {
    themeCode: config?.themeConfig?.theme_code || "core",
    settings: config?.effectiveThemeSettings,
    sections: config?.effectiveHomepageLayout,
    headerPages: storefront?.headerPages ?? [],
    footerPages: storefront?.footerPages ?? [],
  };
  return <CheckoutPageClient shell={shell} />;
}
