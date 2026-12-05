import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  handleHeadlessOptions,
  HEADLESS_NO_STORE_HEADER,
  headlessJson,
} from "@/lib/headless/http";
import { assertStorePublic } from "@/lib/headless/storeGate";
import { lookupAndValidateDiscount } from "@/lib/discounts/validateDiscount";

export async function OPTIONS(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return handleHeadlessOptions(request, params.id);
}

async function validateDiscountCode(request: NextRequest, storeId: string, code: string | null) {
  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;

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
    const admin = createAdminClient();
    const result = await lookupAndValidateDiscount(admin, storeId, code);

    if (!result.valid) {
      return headlessJson(
        {
          valid: false,
          error: {
            code: result.reason,
            message: result.message,
          },
        },
        { cacheControl: HEADLESS_NO_STORE_HEADER, corsHeaders }
      );
    }

    return headlessJson(
      {
        valid: true,
        discount: result.discount,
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
