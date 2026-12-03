import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin/auth";
import { findStores } from "@/lib/admin/findStore";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    await requireAdmin(supabase);

    const q = request.nextUrl.searchParams.get("q") || "";
    const limitParam = Number(request.nextUrl.searchParams.get("limit") || "20");
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 50) : 20;

    const admin = createAdminClient();
    const stores = await findStores(admin, q, { limit });

    return NextResponse.json({ stores });
  } catch (err: any) {
    const status = err?.message?.includes("Unauthorized") ? 401 : 500;
    return NextResponse.json(
      { error: err?.message || "Failed to search stores" },
      { status }
    );
  }
}
