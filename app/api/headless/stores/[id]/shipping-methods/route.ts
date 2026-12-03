import { NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getStoreCorsHeaders,
  handleHeadlessOptions,
  HEADLESS_READ_CACHE_HEADER,
  headlessJson,
} from "@/lib/headless/http";
import { assertStorePublic } from "@/lib/headless/storeGate";

export async function OPTIONS(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = await createServerSupabaseClient();
  const storeId = params.id;
  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;

  const corsHeaders = gate.corsHeaders;

  try {
    const { data: shippingMethods, error } = await supabase
      .from("shipping_methods")
      .select("*")
      .eq("store_id", storeId)
      .eq("active", true)
      .order("rate", { ascending: true });

    if (error) {
      return headlessJson(
        {
          error: {
            code: "DATABASE_ERROR",
            message: error.message,
          },
        },
        { status: 400, corsHeaders }
      );
    }

    return headlessJson(
      { shippingMethods },
      { cacheControl: HEADLESS_READ_CACHE_HEADER, corsHeaders }
    );
  } catch (err) {
    console.error(`[HEADLESS SHIPPING METHODS ERROR]`, err);
    return headlessJson(
      {
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected error occurred while fetching shipping methods.",
        },
      },
      { status: 500, corsHeaders }
    );
  }
}
