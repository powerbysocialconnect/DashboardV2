import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { buildAdminThemeList } from "@/lib/stalls/themeCatalogAdmin";
import type { StallThemeCatalogRow } from "@/lib/stalls/themeShop";

/**
 * GET /api/admin/stalls/themes
 * Lists the stall themes (built-in catalogue plus admin overrides) and the latest catalogue changes.
 */
export async function GET() {
  try {
    await requireAdminUser();
    const admin = createAdminClient();
    const [{ data: rows, error }, { data: audit }] = await Promise.all([
      admin.from("stall_theme_catalog").select("theme_code, price_tier, included_in_plus, pro_only"),
      admin
        .from("stall_theme_catalog_audit")
        .select("id, theme_code, admin_id, action, old_value, new_value, created_at")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    if (error) {
      console.error("[admin/stalls/themes GET]", error.code);
      return NextResponse.json({ error: "Could not load themes." }, { status: 500 });
    }
    type AuditRow = { id: string; theme_code: string; admin_id: string | null; action: string; old_value: unknown; new_value: unknown; created_at: string };
    const auditRows = (audit ?? []) as AuditRow[];
    const adminIds = Array.from(new Set(auditRows.map((a) => a.admin_id).filter((v): v is string => Boolean(v))));
    const emails = new Map<string, string>();
    if (adminIds.length) {
      const { data: profiles } = await admin.from("profiles").select("id, email").in("id", adminIds);
      for (const p of profiles ?? []) emails.set(p.id as string, (p.email as string) || "");
    }
    return NextResponse.json({
      themes: buildAdminThemeList((rows ?? []) as StallThemeCatalogRow[]),
      changes: auditRows.map((a) => ({ ...a, admin_email: a.admin_id ? emails.get(a.admin_id) || null : null })),
    });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
