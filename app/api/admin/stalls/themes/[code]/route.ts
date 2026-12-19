import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { applyThemeCatalogUpdate, parseThemeUpdate } from "@/lib/stalls/themeCatalogAdmin";

/**
 * PATCH /api/admin/stalls/themes/[code]
 * Body: { priceTier: "199"|"299"|"499", includedInPlus: boolean } or { reset: true }.
 * Admin only (is_admin checked server side). Writes one audit row per change.
 */
export async function PATCH(request: NextRequest, props: { params: Promise<{ code: string }> }) {
  try {
    const { user } = await requireAdminUser();
    const { code } = await props.params;
    const parsed = parseThemeUpdate(await request.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const result = await applyThemeCatalogUpdate(createAdminClient(), user.id, code, parsed.value);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ theme: result.theme });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
