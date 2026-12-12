import { notFound } from "next/navigation";
import { getStorefrontRequest } from "@/lib/storefront/storefrontRequest";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { createAdminClient } from "@/lib/supabase/server";
import { readStoreThemeConfig } from "@/lib/stores/readStoreThemeConfig";
import CheckoutPageClient from "./CheckoutPageClient";

export default async function CheckoutPage({ params }: { params: Promise<{ subdomain: string }> }) {
  const access = await getStorefrontRequest((await params).subdomain);
  if (!access?.client) return null;
  if (access.state === "password_locked") {
    return <p className="p-8 text-center">Checkout is unavailable while this store is password protected.</p>;
  }
  if (isSiteModeStore(access.store)) {
    notFound();
  }

  const themeConfig = await readStoreThemeConfig(createAdminClient(), access.store.id);
  return <CheckoutPageClient themeCode={themeConfig?.theme_code || "core"} />;
}
