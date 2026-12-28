import type { Metadata } from "next";
import { headers } from "next/headers";
import { getPasswordPageStore, getStorefrontRequest, storefrontNoIndex } from "@/lib/storefront/storefrontRequest";
import { sanitizeReturnTo } from "@/lib/storefront/unlockHandler";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import { buildBrowserIconMetadata, getStoreBrowserIcons } from "@/lib/storefront/browserIcons";
import DisabledStoreView from "@/components/storefront/DisabledStoreView";
import StorefrontPasswordPage from "@/components/storefront/StorefrontPasswordPage";
import { StorefrontHostProvider } from "@/components/storefront/StorefrontHostProvider";
import { notFound } from "next/navigation";
import { ShopReportProvider } from "@/components/storefront/ShopReport";
import { reportableKind } from "@/lib/stalls/shopKind";

export const dynamic = "force-dynamic";

interface StorefrontLayoutProps {
  children: React.ReactNode;
  params: Promise<{ subdomain: string }>;
}

export async function generateMetadata({ params }: Pick<StorefrontLayoutProps, "params">): Promise<Metadata> {
  const { subdomain } = await params;
  const access = await getStorefrontRequest(subdomain);
  if (!access) return storefrontNoIndex;

  const iconMetadata: Metadata = buildBrowserIconMetadata(await getStoreBrowserIcons(access.store));
  if (!access.client || access.state === "password_locked") {
    return { ...storefrontNoIndex, ...iconMetadata };
  }

  const origin = await getPrimaryStoreOrigin(access.client, access.store);
  return {
    ...iconMetadata,
    metadataBase: new URL(origin),
    alternates: { canonical: "./" },
    openGraph: { url: origin },
  };
}

export default async function StorefrontLayout({ params, children }: StorefrontLayoutProps) {
  const { subdomain } = await params;
  const access = await getStorefrontRequest(subdomain);
  if (!access) notFound();

  const { store, state, client, ownerPreview } = access;
  if (state === "password_locked" && !client) {
    const requestHeaders = await headers();
    const rawError = requestHeaders.get("x-store-unlock-error");
    const error = rawError === "incorrect" || rawError === "rate_limited" ? rawError : undefined;
    return (
      <StorefrontPasswordPage
        store={getPasswordPageStore(store)}
        returnTo={sanitizeReturnTo(requestHeaders.get("x-store-pathname"))}
        error={error}
        isWebsite={access.isSiteMode}
      />
    );
  }

  if (state === "disabled" || state === "suspended_unpaid" || state === "paused_full" || state === "trashed") {
    return (
      <DisabledStoreView
        state={state}
        storeName={store.name}
        publicNoticeCopy={store.public_notice_copy}
        isWebsite={access.isSiteMode}
      />
    );
  }

  const requestHeaders = await headers();
  const shortUrls = Boolean(requestHeaders.get("x-store-pathname"));
  const reportKind = reportableKind(store);

  return (
    <StorefrontHostProvider shortUrls={shortUrls}>
      {ownerPreview && (
        <div className="border-b border-[#E9DFD4] bg-[#FAF7F2] px-4 py-2 text-center text-sm font-medium text-[#18181B]">
          Preview: {access.isSiteMode ? "website" : "store"} is password protected
        </div>
      )}
      {state === "paused_checkout" && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-center text-sm font-medium text-amber-900 dark:text-amber-200">
          {store.public_notice_copy ||
            "This store is currently in browse-only mode. Checkout is temporarily paused."}
        </div>
      )}
      {reportKind ? (
        <ShopReportProvider storeId={store.id} kind={reportKind}>
          {children}
        </ShopReportProvider>
      ) : (
        children
      )}
    </StorefrontHostProvider>
  );
}
