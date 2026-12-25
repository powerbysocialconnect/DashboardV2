import { getStorefrontRequest, getStorefrontShell } from "@/lib/storefront/storefrontRequest";
import { notFound } from "next/navigation";
import type { Store } from "@/types/database";
import SuccessPageClient from "./SuccessPageClient";
import { logShellReadFallback, publicStoreFields } from "@/lib/stores/fallbackStorePublic";
import { createAdminClient } from "@/lib/supabase/server";
import { loadClaimableOrderBySession } from "@/lib/storefront/loadOrderBySession";

export default async function SuccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams?: Promise<{ session_id?: string | string[] }>;
}) {
  const [{ subdomain }, resolvedSearch] = await Promise.all([
    params,
    searchParams ?? Promise.resolve({} as { session_id?: string | string[] }),
  ]);
  const access = await getStorefrontRequest(subdomain);
  if (!access?.client) return null;
  if (access.isSiteMode) notFound();

  const rawSession = Array.isArray(resolvedSearch.session_id)
    ? resolvedSearch.session_id[0]
    : resolvedSearch.session_id;

  // The customer has just paid: a timed-out theme read must not show an error here.
  // Fall back to the default design and keep the order confirmation on screen.
  const [storefront, initialOrder] = await Promise.all([
    getStorefrontShell(subdomain).catch((error: unknown) => {
      logShellReadFallback("success page", error);
      return null;
    }),
    rawSession
      ? loadClaimableOrderBySession(createAdminClient(), access.store.id, rawSession).catch(() => null)
      : Promise.resolve(null),
  ]);
  const config = storefront?.config ?? null;

  return (
    <SuccessPageClient
      // Fallback uses public fields only: owner, plan and billing data never reach the browser.
      store={(config?.store ?? publicStoreFields(access.store)) as Store}
      degraded={!config}
      initialOrder={initialOrder}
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
