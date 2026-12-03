import type { Metadata } from "next";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { findPausedStore } from "@/lib/storefront/paused-store";
import { resolveStorefront } from "@/lib/storefront/resolveStoreConfig";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import DisabledStoreView from "@/components/storefront/DisabledStoreView";
import { notFound } from "next/navigation";

interface StorefrontLayoutProps {
  children: React.ReactNode;
  params: Promise<{ subdomain: string }>;
}

export async function generateMetadata(props: {
  params: Promise<{ subdomain: string }>;
}): Promise<Metadata> {
  const params = await props.params;
  const supabase = await createServerSupabaseClient();
  const storefront = await resolveStorefront(supabase, params.subdomain);

  if (!storefront) {
    return {};
  }

  const origin = await getPrimaryStoreOrigin(supabase, storefront.config.store);
  return {
    metadataBase: new URL(origin),
    alternates: {
      canonical: "./",
    },
    openGraph: {
      url: origin,
    },
  };
}

export default async function StorefrontLayout(props: StorefrontLayoutProps) {
  const params = await props.params;

  const {
    children
  } = props;

  const supabase = await createServerSupabaseClient();
  const storefront = await resolveStorefront(supabase, params.subdomain);

  if (!storefront) {
    const { data: gateRows } = await supabase.rpc("resolve_store_gate", {
      p_host: `${params.subdomain.toLowerCase()}.pixeocommerce.com`,
    });
    const gate = Array.isArray(gateRows) ? gateRows[0] : gateRows;
    if (
      gate?.effective_state &&
      gate.effective_state !== "active" &&
      gate.effective_state !== "paused_checkout"
    ) {
      return (
        <DisabledStoreView
          state={gate.effective_state}
          storeName={gate.store_name}
          publicNoticeCopy={gate.public_notice_copy}
        />
      );
    }

    const pausedStore = await findPausedStore(params.subdomain);
    if (!pausedStore) notFound();
    return (
      <DisabledStoreView
        state="paused_full"
        storeName={pausedStore.name}
        publicNoticeCopy={pausedStore.public_notice_copy}
      />
    );
  }

  if (storefront.isDisabled) {
    const gateState =
      storefront.gateState && storefront.gateState !== "active" && storefront.gateState !== "paused_checkout"
        ? storefront.gateState
        : "disabled";
    return (
      <DisabledStoreView
        state={gateState}
        storeName={storefront.config.store.name}
        publicNoticeCopy={storefront.publicNoticeCopy}
      />
    );
  }

  return (
    <>
      {storefront.publicStatus === "paused_checkout" && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-center text-sm font-medium text-amber-900 dark:text-amber-200">
          {storefront.publicNoticeCopy ||
            "This store is currently in browse-only mode. Checkout is temporarily paused."}
        </div>
      )}
      {children}
    </>
  );
}
