import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getStoreCorsHeaders,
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

  const corsHeaders = gate.corsHeaders;

  try {
    const { data: categories, error } = await supabase
      .from("categories")
      .select("*")
      .eq("store_id", storeId)
      .order("name", { ascending: true });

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

    return headlessJson({ categories }, { cacheControl: HEADLESS_READ_CACHE_HEADER, corsHeaders });
  } catch {
    return headlessJson(
      {
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected error occurred while fetching categories.",
        },
      },
      { status: 500, corsHeaders }
    );
  }
}
