import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import { getStoreConfig } from "@/lib/stores/getStoreConfig";
import { notFound } from "next/navigation";
import SuccessPageClient from "./SuccessPageClient";

export default async function SuccessPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const access = await getStorefrontRequest((await params).subdomain);
  if (!access?.client) return null;
  if (access.isSiteMode) notFound();

  const config = await getStoreConfig(access.client, access.store.id);
  if (!config) notFound();

  return <SuccessPageClient store={config.store} themeCode={config.themeConfig?.theme_code ?? "core"} />;
}
