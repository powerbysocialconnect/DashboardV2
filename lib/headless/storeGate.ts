import { createAdminClient } from "@/lib/supabase/server";
import { buildHeadlessCorsHeaders, headlessJson } from "@/lib/headless/http";
import {
  canStoreAcceptCheckout,
  getEffectiveState,
  type EffectiveStoreState,
} from "@/lib/stores/storeState";
import { getVerifiedStoreDomains } from "@/lib/stores/origin";

export interface GateCheckedStore {
  id: string;
  name: string;
  subdomain: string;
  public_status: string | null;
  billing_status: string | null;
  is_disabled: boolean | null;
  grace_ends_at: string | null;
  custom_storefront_url: string | null;
}

type GateResult =
  | {
      ok: true;
      store: GateCheckedStore;
      state: EffectiveStoreState;
      corsHeaders: Record<string, string>;
    }
  | {
      ok: false;
      response: Response;
    };

async function loadStoreForGate(storeId: string): Promise<GateCheckedStore | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("stores")
    .select(
      "id, name, subdomain, public_status, billing_status, is_disabled, grace_ends_at, custom_storefront_url"
    )
    .eq("id", storeId)
    .maybeSingle();
  return (data as GateCheckedStore | null) ?? null;
}

export async function assertStorePublic(
  request: Request,
  storeId: string
): Promise<GateResult> {
  const store = await loadStoreForGate(storeId);
  if (!store) {
    return {
      ok: false,
      response: headlessJson(
        {
          error: {
            code: "STORE_NOT_FOUND",
            message: "The requested store does not exist or is inactive.",
          },
        },
        { status: 404, cacheControl: "no-store" }
      ),
    };
  }

  const { domains: verifiedDomains } = await getVerifiedStoreDomains(
    createAdminClient(),
    storeId
  ).catch(() => ({ domains: [] as string[] }));
  const corsHeaders = buildHeadlessCorsHeaders(
    request,
    store.custom_storefront_url,
    verifiedDomains
  );
  const state = getEffectiveState(store);

  if (state === "trashed") {
    return {
      ok: false,
      response: headlessJson(
        {
          error: {
            code: "STORE_NOT_FOUND",
            message: "This store has closed.",
          },
        },
        { status: 404, cacheControl: "no-store", corsHeaders }
      ),
    };
  }

  if (state === "disabled" || state === "suspended_unpaid") {
    return {
      ok: false,
      response: headlessJson(
        {
          error: {
            code: "STORE_DISABLED",
            message: "This store is currently unavailable.",
          },
        },
        { status: 403, cacheControl: "no-store", corsHeaders }
      ),
    };
  }

  if (state === "paused_full") {
    return {
      ok: false,
      response: headlessJson(
        {
          error: {
            code: "STORE_PAUSED",
            message: "This store is temporarily paused.",
          },
        },
        { status: 423, cacheControl: "no-store", corsHeaders }
      ),
    };
  }

  return { ok: true, store, state, corsHeaders };
}

export async function assertStoreCanSell(
  request: Request,
  storeId: string
): Promise<GateResult> {
  const res = await assertStorePublic(request, storeId);
  if (!res.ok) return res;

  const checkoutCheck = canStoreAcceptCheckout(res.store);
  if (!checkoutCheck.allowed) {
    if (checkoutCheck.state === "paused_checkout") {
      return {
        ok: false,
        response: headlessJson(
          {
            error: {
              code: "CHECKOUT_PAUSED",
              message: "Checkout is temporarily paused for this store.",
            },
          },
          { status: 403, cacheControl: "no-store", corsHeaders: res.corsHeaders }
        ),
      };
    }

    return {
      ok: false,
      response: headlessJson(
        {
          error: {
            code: "STORE_DISABLED",
            message: "This store is currently unavailable.",
          },
        },
        { status: 403, cacheControl: "no-store", corsHeaders: res.corsHeaders }
      ),
    };
  }

  return res;
}
