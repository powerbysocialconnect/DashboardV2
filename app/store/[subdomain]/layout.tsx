import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { findPausedStore } from "@/lib/storefront/paused-store";
import { resolveStorefront } from "@/lib/storefront/resolveStoreConfig";
import { ACCESS_COOKIE, verifyAccessToken } from "@/lib/storefront/access";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import DisabledStoreView from "@/components/storefront/DisabledStoreView";
import type { StoreGateState } from "@/components/storefront/StoreGatePage";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

interface StorefrontLayoutProps {
  children: React.ReactNode;
  params: Promise<{ subdomain: string }>;
}

const DISABLED_GATE_STATES = new Set<StoreGateState>([
  "disabled",
  "suspended_unpaid",
  "paused_full",
  "trashed",
]);

function toDisabledGateState(state: string | undefined): StoreGateState {
  return state && DISABLED_GATE_STATES.has(state as StoreGateState)
    ? (state as StoreGateState)
    : "disabled";
}

async function isOwnerOrAdminSession(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  storeId: string
): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
  if (!user) return false;

  const admin = createAdminClient();
  const { data: storeRow } = await admin
    .from("stores")
    .select("owner_id")
    .eq("id", storeId)
    .maybeSingle();

  if (storeRow?.owner_id === user.id) return true;

  const { data: profile } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  return Boolean(profile?.is_admin);
}

/**
 * Fallback password gate view until Pixel's StorefrontPasswordPage component lands.
 */
function StorefrontPasswordFallback(props: {
  store: {
    name: string;
    logoUrl: string | null;
    headline?: string;
    message?: string;
    subdomain: string;
  };
  returnTo: string;
  error?: "incorrect" | "rate_limited";
}) {
  const { store, returnTo, error } = props;
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF7F2] px-4 py-12 text-[#18181B]">
      <div className="w-full max-w-md rounded-2xl border border-[#E9DFD4] bg-[#FFFDFA] p-8 shadow-sm">
        <div className="mb-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#6F665D]">
            {store.name}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            {store.headline || "Private drop"}
          </h1>
          {store.message && (
            <p className="mt-2 text-sm text-[#6F665D]">{store.message}</p>
          )}
        </div>

        <form method="post" action="/api/storefront/unlock" className="space-y-4">
          <input type="hidden" name="subdomain" value={store.subdomain} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <div>
            <label
              htmlFor="storefront-password"
              className="block text-sm font-medium text-[#18181B]"
            >
              Password
            </label>
            <input
              id="storefront-password"
              name="password"
              type="password"
              required
              autoFocus
              className="mt-1.5 h-12 w-full rounded-lg border border-[#E9DFD4] bg-white px-3.5 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
              placeholder="Enter store password"
            />
          </div>
          {error === "incorrect" && (
            <p className="text-sm text-[#B4553F]" role="alert">
              Incorrect password. Please try again.
            </p>
          )}
          {error === "rate_limited" && (
            <p className="text-sm text-[#B4553F]" role="alert">
              Too many attempts. Please wait a moment and try again.
            </p>
          )}
          <button
            type="submit"
            className="h-12 w-full rounded-lg bg-[#18181B] px-4 text-sm font-medium text-white transition hover:bg-[#27272A]"
          >
            Enter store
          </button>
        </form>
      </div>
    </div>
  );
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
  if (storefront.gateState === "password_locked") {
    return {
      metadataBase: new URL(origin),
      robots: {
        index: false,
        follow: false,
      },
    };
  }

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
      gate.effective_state !== "paused_checkout" &&
      gate.effective_state !== "password_locked"
    ) {
      return (
        <DisabledStoreView
          state={toDisabledGateState(gate.effective_state)}
          storeName={gate.name}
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

  if (storefront.gateState === "password_locked") {
    const cookieStore = await cookies();
    const token = cookieStore.get(ACCESS_COOKIE)?.value;
    const cookieUnlocked = await verifyAccessToken(token, {
      storeId: storefront.config.store.id,
      version: storefront.passwordVersion ?? 0,
    }).catch(() => false);

    const ownerPreview = !cookieUnlocked
      ? await isOwnerOrAdminSession(supabase, storefront.config.store.id)
      : false;

    if (!cookieUnlocked && !ownerPreview) {
      const hdrs = await headers();
      const returnTo = hdrs.get("x-store-pathname") || "/";
      const rawError = hdrs.get("x-store-unlock-error");
      const error =
        rawError === "incorrect" || rawError === "rate_limited" ? rawError : undefined;
      return (
        <StorefrontPasswordFallback
          store={{
            name: storefront.config.store.name,
            logoUrl: storefront.config.store.logo_url ?? null,
            headline: storefront.storefrontPage?.headline,
            message: storefront.storefrontPage?.message,
            subdomain: params.subdomain,
          }}
          returnTo={returnTo}
          error={error}
        />
      );
    }

    return (
      <>
        {ownerPreview && (
          <div className="border-b border-[#E9DFD4] bg-[#FAF7F2] px-4 py-2 text-center text-sm font-medium text-[#18181B]">
            Preview: store is password protected
          </div>
        )}
        {children}
      </>
    );
  }

  if (storefront.isDisabled) {
    return (
      <DisabledStoreView
        state={toDisabledGateState(storefront.gateState)}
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
