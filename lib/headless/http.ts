import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  buildHeadlessCorsHeaders,
  HEADLESS_NO_STORE_HEADER,
  HEADLESS_READ_CACHE_HEADER,
  slugifyProductName,
} from "./utils";

export {
  buildHeadlessCorsHeaders,
  HEADLESS_NO_STORE_HEADER,
  HEADLESS_READ_CACHE_HEADER,
  slugifyProductName,
};

export async function getStoreCorsHeaders(
  request: Request,
  storeId: string
): Promise<Record<string, string>> {
  const requestOrigin = request.headers.get("origin");
  if (!requestOrigin) {
    return { Vary: "Origin" };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const [{ data: store }, { data: domains }] = await Promise.all([
      supabase
        .from("stores")
        .select("custom_storefront_url")
        .eq("id", storeId)
        .maybeSingle(),
      supabase
        .from("store_domains")
        .select("domain")
        .eq("store_id", storeId)
        .eq("verification_status", "verified"),
    ]);

    return buildHeadlessCorsHeaders(
      request,
      store?.custom_storefront_url,
      (domains || []).map((d: any) => d.domain)
    );
  } catch {
    return { Vary: "Origin" };
  }
}

export async function handleHeadlessOptions(
  request: Request,
  storeId: string
): Promise<NextResponse> {
  const corsHeaders = await getStoreCorsHeaders(request, storeId);
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders,
  });
}

export function headlessJson(
  data: unknown,
  options: {
    status?: number;
    cacheControl?: string;
    corsHeaders?: Record<string, string>;
  } = {}
): NextResponse {
  const headers: Record<string, string> = {
    ...(options.corsHeaders || { Vary: "Origin" }),
  };

  if (options.cacheControl) {
    headers["Cache-Control"] = options.cacheControl;
  }

  return NextResponse.json(data, {
    status: options.status ?? 200,
    headers,
  });
}
