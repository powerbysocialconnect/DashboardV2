import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { processStorefrontContact } from "@/lib/storefront/contactSubmit";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const admin = createAdminClient();
    const result = await processStorefrontContact(admin, {
      storeId: typeof body?.storeId === "string" ? body.storeId : null,
      subdomain: typeof body?.subdomain === "string" ? body.subdomain : null,
      name: String(body?.name || ""),
      email: String(body?.email || ""),
      message: String(body?.message || ""),
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to submit contact form" },
      { status: 500 }
    );
  }
}
