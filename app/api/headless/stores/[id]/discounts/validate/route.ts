import { NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getStoreCorsHeaders,
  handleHeadlessOptions,
  HEADLESS_NO_STORE_HEADER,
  headlessJson,
} from "@/lib/headless/http";
import { assertStorePublic } from "@/lib/headless/storeGate";

export async function OPTIONS(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

async function validateDiscountCode(request: NextRequest, storeId: string, code: string | null) {
  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;

  const supabase = await createServerSupabaseClient();
  const corsHeaders = gate.corsHeaders;

  if (!code || !code.trim()) {
    return headlessJson(
      {
        error: {
          code: "MISSING_CODE",
          message: "No discount code was provided.",
        },
      },
      { status: 400, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
    );
  }

  try {
    const { data: discount, error } = await supabase
      .from("discounts")
      .select("*")
      .eq("store_id", storeId)
      .eq("code", code.trim().toUpperCase())
      .eq("is_active", true)
      .maybeSingle();

    if (error || !discount) {
      return headlessJson(
        {
          valid: false,
          error: {
            code: "INVALID_DISCOUNT",
            message: "Invalid or inactive discount code",
          },
        },
        { cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    if (discount.expires_at && new Date(discount.expires_at) < new Date()) {
      return headlessJson(
        {
          valid: false,
          error: {
            code: "DISCOUNT_EXPIRED",
            message: "This discount code has expired",
          },
        },
        { cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    if (discount.max_uses && discount.uses_count >= discount.max_uses) {
      return headlessJson(
        {
          valid: false,
          error: {
            code: "DISCOUNT_LIMIT_REACHED",
            message: "This discount code has reached its usage limit",
          },
        },
        { cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    if (discount.starts_at && new Date(discount.starts_at) > new Date()) {
      return headlessJson(
        {
          valid: false,
          error: {
            code: "DISCOUNT_NOT_YET_ACTIVE",
            message: "This discount code is not yet active",
          },
        },
        { cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    return headlessJson(
      {
        valid: true,
        discount: {
          id: discount.id,
          code: discount.code,
          type: discount.type,
          value: discount.value,
          min_order_amount: discount.min_order_amount,
        },
      },
      { cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
    );
  } catch (err) {
    console.error(`[HEADLESS DISCOUNT VALIDATION ERROR]`, err);
    return headlessJson(
      {
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected error occurred during discount validation.",
        },
      },
      { status: 500, cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
    );
  }
}

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { searchParams } = new URL(request.url);
  return validateDiscountCode(request, params.id, searchParams.get("code"));
}

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  let code: string | null = null;
  try {
    const body = await request.json();
    if (body && typeof body.code === "string") {
      code = body.code;
    }
  } catch {
    // handled by missing code check
  }
  return validateDiscountCode(request, params.id, code);
}
