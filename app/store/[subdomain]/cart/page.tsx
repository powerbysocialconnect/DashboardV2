import { notFound } from "next/navigation";
import { getStorefrontRequest, getStorefrontShell } from "@/lib/storefront/storefrontRequest";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { STALL_THEME_CODES } from "@/lib/billing/plans";
import StorefrontPage from "../page";
import CartPageClient from "./CartPageClient";
import { logShellReadFallback } from "@/lib/stores/fallbackStorePublic";

export default async function CartPage({ params }: { params: Promise<{ subdomain: string }> }) {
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
  // A timed-out theme read falls back to the default design; the cart stays usable.
  const storefront = await getStorefrontShell(subdomain).catch((error: unknown) => {
    logShellReadFallback("cart page", error);
    return null;
  });
  const config = storefront?.config;
  const stall = (config?.store as { stall?: Record<string, unknown> | null } | undefined)?.stall ?? null;
  const shell = {
    themeCode: config?.themeConfig?.theme_code || "core",
    settings: config?.effectiveThemeSettings,
    sections: config?.effectiveHomepageLayout,
    headerPages: storefront?.headerPages ?? [],
    footerPages: storefront?.footerPages ?? [],
  };
  // Stall themes keep their own bag, so /cart opens the stall with that bag open.
  // La Famous Boutique has its own bag page and draws it inside the shell.
  const themeCode: string = shell.themeCode;
  if (STALL_THEME_CODES.has(themeCode) && themeCode !== "la-famous-boutique") {
    return <StorefrontPage params={params} />;
  }
  return <CartPageClient shell={shell} stall={stall} />;
}
