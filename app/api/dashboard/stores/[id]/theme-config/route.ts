import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import {
  loadStoreThemeEditorPayload,
  saveStoreThemeEditorPayload,
} from "@/lib/themes/themeConfigService";

async function assertStoreOwnerOrAdmin(storeId: string) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized", status: 401 } as const;
  }

  const admin = createAdminClient();
  const [{ data: store }, { data: profile }] = await Promise.all([
    admin
      .from("stores")
      .select("id, owner_id, public_status")
      .eq("id", storeId)
      .maybeSingle(),
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!store) {
    return { error: "Store not found", status: 404 } as const;
  }

  const isAdmin = profile?.is_admin === true;
  if (store.owner_id !== user.id && !isAdmin) {
    return { error: "Forbidden", status: 403 } as const;
  }

  if (store.public_status === "trashed" && !isAdmin) {
    return { error: "Store is in trash", status: 403 } as const;
  }

  return { user, admin, isAdmin } as const;
}

/**
 * GET /api/dashboard/stores/[id]/theme-config
 * Owner (or admin) reads the store's theme config, resolved defaults, section order, logo, categories, and products.
 */
export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const payload = await loadStoreThemeEditorPayload(access.admin, storeId);
    if (!payload) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    return NextResponse.json(payload);
  } catch (err: unknown) {
    console.error("[dashboard/theme-config GET]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/dashboard/stores/[id]/theme-config
 * Owner (or admin) saves updated theme config (tokens, sections, sectionOrder, logoUrl).
 * Enforces store ownership, plan theme entitlement, and schema validation server-side.
 */
export async function PUT(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json();
    const result = await saveStoreThemeEditorPayload(access.admin, {
      storeId,
      actorUserId: access.user.id,
      isAdmin: access.isAdmin,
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
          ...(result.requiresUpgrade ? { requiresUpgrade: true } : {}),
          ...(result.requiredPlan ? { requiredPlan: result.requiredPlan } : {}),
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
    console.error("[dashboard/theme-config PUT]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Internal error" },
      { status: 500 }
    );
  }
}
