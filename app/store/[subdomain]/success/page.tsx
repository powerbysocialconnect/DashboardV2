import { getStorefrontRequest, getStorefrontShell } from "@/lib/storefront/storefrontRequest";
import { notFound } from "next/navigation";
import SuccessPageClient from "./SuccessPageClient";

export default async function SuccessPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  if (access.isSiteMode) notFound();

  const storefront = await getStorefrontShell(subdomain);
  if (!storefront?.config) notFound();
  const config = storefront.config;

  return (
    <SuccessPageClient
      store={config.store}
      themeCode={config.themeConfig?.theme_code ?? "core"}
      shell={{
        themeCode: config.themeConfig?.theme_code || "core",
        settings: config.effectiveThemeSettings,
        sections: config.effectiveHomepageLayout,
        headerPages: storefront.headerPages,
        footerPages: storefront.footerPages,
      }}
    />
  );
}
