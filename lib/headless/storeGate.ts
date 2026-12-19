import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { buildHeadlessCorsHeaders, headlessJson } from "@/lib/headless/http";
import {
  canStoreAcceptCheckout,
  getEffectiveState,
  type EffectiveStoreState,
} from "@/lib/stores/storeState";
import { getVerifiedStoreDomains } from "@/lib/stores/origin";
import { ACCESS_COOKIE, verifyAccessToken } from "@/lib/storefront/access";
import { isSiteModeStore } from "@/lib/themes/siteMode";

export const STOREFRONT_TOKEN_HEADER = "X-PXC-Storefront-Token";

export interface GateCheckedStore {
  id: string;
  name: string;
  subdomain: string;
  public_status: string | null;
  billing_status: string | null;
  is_disabled: boolean | null;
  grace_ends_at: string | null;
  custom_storefront_url: string | null;
  access_mode: string | null;
  storefront_password_version: number | null;
  branding?: Record<string, unknown> | null;
  current_plan_name?: string | null;
  stall_closed_at?: string | null;
  stall_paused?: boolean | null;
}

export interface StoreGateDeps {
  loadStore: (storeId: string) => Promise<GateCheckedStore | null>;
  getVerifiedDomains: (storeId: string) => Promise<string[]>;
  verifyToken: (
    token: string | undefined,
    opts: { storeId: string; version: number }
  ) => Promise<boolean>;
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
  const { data, error } = await admin
    .from("stores")
    .select(
      "id, name, subdomain, public_status, billing_status, is_disabled, grace_ends_at, custom_storefront_url, access_mode, storefront_password_version, branding, current_plan_name, stall_closed_at, stall_paused"
    )
    .eq("id", storeId)
    .maybeSingle();
  if (error || !data || (data.access_mode !== "public" && data.access_mode !== "password")) return null;
  return data as GateCheckedStore;
}

const DEFAULT_GATE_DEPS: StoreGateDeps = {
  loadStore: loadStoreForGate,
  getVerifiedDomains: async (storeId: string) => {
    const { domains } = await getVerifiedStoreDomains(createAdminClient(), storeId).catch(
      () => ({ domains: [] as string[] })
    );
    return domains;
  },
  verifyToken: verifyAccessToken,
};

/**
 * Extracts the storefront unlock token from X-PXC-Storefront-Token or the __pxc_store cookie.
 */
export function extractStorefrontAccessToken(request: Request): string | undefined {
  const headerToken = request.headers.get(STOREFRONT_TOKEN_HEADER)?.trim();
  if (headerToken) return headerToken;

  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return undefined;

  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const name = part.slice(0, eqIndex).trim();
    if (name !== ACCESS_COOKIE) continue;
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!rawValue) return undefined;
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }
  return undefined;
}

export async function assertStorePublicWithDeps(
  request: Request,
  storeId: string,
  deps: StoreGateDeps = DEFAULT_GATE_DEPS
): Promise<GateResult> {
  const store = await deps.loadStore(storeId);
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

  const verifiedDomains = await deps.getVerifiedDomains(storeId).catch(() => [] as string[]);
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

  if (state === "password_locked") {
    const token = extractStorefrontAccessToken(request);
    const version = store.storefront_password_version;
    const unlocked = typeof version === "number" &&
      await deps.verifyToken(token, { storeId: store.id, version });
    if (!unlocked) {
      const response = headlessJson(
        {
          error: {
            code: "STOREFRONT_LOCKED",
            message: "This storefront is password protected.",
          },
        },
        { status: 403, cacheControl: "no-store, private", corsHeaders }
      );
      response.headers.set("Vary", "Origin, Cookie, X-PXC-Storefront-Token");
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
      return { ok: false, response };
    }
  }

  return { ok: true, store, state, corsHeaders };
}

export async function assertStorePublic(
  request: Request,
  storeId: string
): Promise<GateResult> {
  return assertStorePublicWithDeps(request, storeId, DEFAULT_GATE_DEPS);
}

export async function assertStoreCanSellWithDeps(
  request: Request,
  storeId: string,
  deps: StoreGateDeps = DEFAULT_GATE_DEPS
): Promise<GateResult> {
  const res = await assertStorePublicWithDeps(request, storeId, deps);
  if (!res.ok) return res;

  if (res.state === "password_locked") {
    const response = headlessJson(
      {
        error: {
          code: "STOREFRONT_LOCKED",
          message: "Checkout is unavailable while this storefront is password protected.",
        },
      },
      { status: 403, cacheControl: "no-store, private", corsHeaders: res.corsHeaders }
    );
    response.headers.set("Vary", "Origin, Cookie, X-PXC-Storefront-Token");
    return { ok: false, response };
  }

  if (isSiteModeStore(res.store)) {
    return {
      ok: false,
      response: headlessJson(
        {
          error: {
            code: "SITE_MODE_CHECKOUT_DISABLED",
            message: "Checkout is not available on site-only plans.",
          },
        },
        { status: 403, cacheControl: "no-store", corsHeaders: res.corsHeaders }
      ),
    };
  }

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

export async function assertStoreCanSell(
  request: Request,
  storeId: string
): Promise<GateResult> {
  return assertStoreCanSellWithDeps(request, storeId, DEFAULT_GATE_DEPS);
}

export function getHeadlessStoreClient(gate: Extract<GateResult, { ok: true }>) {
  return gate.state === "password_locked"
    ? createAdminClient() as Awaited<ReturnType<typeof createServerSupabaseClient>>
    : createServerSupabaseClient();
}
