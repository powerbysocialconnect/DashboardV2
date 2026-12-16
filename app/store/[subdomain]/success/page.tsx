import { getStorefrontRequest, getStorefrontShell } from "@/lib/storefront/storefrontRequest";
import { notFound } from "next/navigation";
import SuccessPageClient from "./SuccessPageClient";

export default async function SuccessPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  if (access.isSiteMode) notFound();

  // The customer has just paid: a timed-out theme read must not show an error here.
  // Fall back to the default design and keep the order confirmation on screen.
  const storefront = await getStorefrontShell(subdomain).catch(() => null);
  const config = storefront?.config ?? null;

  return (
    <SuccessPageClient
      store={config?.store ?? access.store}
      themeCode={config?.themeConfig?.theme_code ?? "core"}
      shell={{
        themeCode: config?.themeConfig?.theme_code || "core",
        settings: config?.effectiveThemeSettings,
        sections: config?.effectiveHomepageLayout,
        headerPages: storefront?.headerPages ?? [],
        footerPages: storefront?.footerPages ?? [],
      }}
    />
  );
}
