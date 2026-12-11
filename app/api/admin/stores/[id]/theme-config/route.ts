import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import {
  loadStoreThemeEditorPayload,
  saveStoreThemeEditorPayload,
} from "@/lib/themes/themeConfigService";

async function requireAdmin(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized", status: 401 } as const;

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!profile?.is_admin) return { error: "Forbidden", status: 403 } as const;
  return { user } as const;
}

/**
 * GET /api/admin/stores/[id]/theme-config
 * Returns the store's current theme config merged with schema defaults, sectionOrder, logoUrl, categories, and products.
 */
export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const supabase = await createServerSupabaseClient();
    const auth = await requireAdmin(supabase);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const adminClient = createAdminClient();
    const payload = await loadStoreThemeEditorPayload(adminClient, params.id);
    if (!payload) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    return NextResponse.json(payload);
  } catch (err: unknown) {
    console.error("[theme-config GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/admin/stores/[id]/theme-config
 * Save updated theme config (tokens + sections + sectionOrder + logoUrl) for any store.
 * Admin-only. Validates payload against theme schema and logs the edit before saving.
 */
export async function PUT(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const supabase = await createServerSupabaseClient();
    const auth = await requireAdmin(supabase);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const adminClient = createAdminClient();
    const result = await saveStoreThemeEditorPayload(adminClient, {
      storeId: params.id,
      actorUserId: auth.user.id,
      isAdmin: true,
      themeCode: body?.themeCode,
      tokens: body?.tokens,
      sections: body?.sections,
      sectionOrder: body?.sectionOrder,
      logoUrl: body?.logoUrl,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          ...(result.details ? { details: result.details } : {}),
        },
        { status: result.status }
      );
    }

    return NextResponse.json({
      success: true,
      themeCode: result.themeCode,
      sectionOrder: result.sectionOrder,
    });
  } catch (err: unknown) {
    console.error("[theme-config PUT]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}
