import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { uploadThemeAsset } from "@/lib/themes/themeAssetUpload";
import { logStoreAction } from "@/lib/admin/logStoreAction";

/**
 * POST /api/admin/stores/[id]/theme-assets
 * Admin-only image upload for any theme editor field on any store.
 * Uses the same server-side MIME, magic-byte, size, and store-scoped path checks.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const admin = createAdminClient();
    const { data: store } = await admin
      .from("stores")
      .select("id")
      .eq("id", storeId)
      .maybeSingle();

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const sectionId = String(formData.get("sectionId") || "section");
    const fieldKey = String(formData.get("fieldKey") || formData.get("field") || "image");

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadThemeAsset(admin, {
      storeId,
      buffer,
      contentType: file.type,
      sectionId,
      fieldKey,
      enforceStorageQuota: false,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, ...(result.code ? { code: result.code } : {}) },
        { status: result.status }
      );
    }

    await logStoreAction(admin, {
      store_id: storeId,
      action: "theme_asset_uploaded",
      details: {
        actor_role: "admin",
        section_id: sectionId,
        field_key: fieldKey,
        path: result.path,
        bytes: result.bytes,
      },
      performed_by: user.id,
    });

    return NextResponse.json({
      url: result.url,
      path: result.path,
      bytes: result.bytes,
    });
  } catch (err: unknown) {
    console.error("[admin/theme-assets POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to upload image" },
      { status: 500 }
    );
  }
}
