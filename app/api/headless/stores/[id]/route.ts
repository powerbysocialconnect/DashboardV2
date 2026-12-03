import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  buildHeadlessCorsHeaders,
  handleHeadlessOptions,
  HEADLESS_READ_CACHE_HEADER,
  headlessJson,
} from "@/lib/headless/http";
import { assertStorePublic } from "@/lib/headless/storeGate";

export async function OPTIONS(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = await createServerSupabaseClient();
  const storeId = params.id;

  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;

  try {
    const { data: storeRow, error } = await supabase
      .from("stores")
      .select(`
        id,
        name,
        subdomain,
        description,
        logo_url,
        currency,
        branding,
        status,
        custom_storefront_url
      `)
      .eq("id", storeId)
      .single();

    if (error || !storeRow) {
      return headlessJson(
        {
          error: {
            code: "STORE_NOT_FOUND",
            message: "The requested store does not exist or is inactive.",
          },
        },
        { status: 404, cacheControl: HEADLESS_READ_CACHE_HEADER }
      );
    }

    const corsHeaders = buildHeadlessCorsHeaders(request, storeRow.custom_storefront_url);
    const { custom_storefront_url: _omit, ...store } = storeRow;

    const { data: themeConfig } = await supabase
      .from("store_theme_configs")
      .select("*")
      .eq("store_id", storeId)
      .maybeSingle();

    return headlessJson(
      {
        store,
        themeConfig,
      },
      { cacheControl: HEADLESS_READ_CACHE_HEADER, corsHeaders }
    );
  } catch {
    return headlessJson(
      {
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected error occurred while fetching store info.",
        },
      },
      { status: 500 }
    );
  }
}
