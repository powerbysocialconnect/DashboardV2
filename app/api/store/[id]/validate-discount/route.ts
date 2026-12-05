import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { assertStorePublic } from "@/lib/headless/storeGate";
import { lookupAndValidateDiscount } from "@/lib/discounts/validateDiscount";

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const storeId = params.id;
  const gate = await assertStorePublic(request, storeId);
  if (!gate.ok) return gate.response;

  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code || !code.trim()) {
    return NextResponse.json({ error: "No code provided" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const result = await lookupAndValidateDiscount(admin, storeId, code);
    if (!result.valid) {
      return NextResponse.json({ valid: false, error: result.message });
    }

    return NextResponse.json({
      valid: true,
      discount: result.discount,
    });
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
