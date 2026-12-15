import { NextRequest, NextResponse } from "next/server";
import { noteNonOwnerSave } from "@/lib/admin/editStoreServer";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { uploadStoreAsset } from "@/lib/admin/storeOps/assets";
import { getThemeByCode } from "@/lib/themes/registry";
import { isAllowedAssetFieldForTheme } from "@/lib/themes/merchantBrandingSchema";

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storeId } = await props.params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const [{ data: store }, { data: profile }] = await Promise.all([
      admin.from("stores").select("id, owner_id, public_status").eq("id", storeId).maybeSingle(),
      admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
    ]);

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }
    if (store.owner_id !== user.id && !profile?.is_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (store.public_status === "trashed") {
      return NextResponse.json({ error: "Store is in trash" }, { status: 403 });
    }
    await noteNonOwnerSave({ userId: user.id, store, area: "Images", detail: "Uploaded a logo or brand image", admin });

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const field = String(formData.get("field") || "logo");

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const { data: themeConfig } = await admin
      .from("store_theme_configs")
      .select("theme_code")
      .eq("store_id", storeId)
      .maybeSingle();
    const themeDef =
      getThemeByCode(themeConfig?.theme_code || "core") || getThemeByCode("core");
    if (!themeDef || !isAllowedAssetFieldForTheme(themeDef, field)) {
      return NextResponse.json(
        { error: `Image upload field "${field}" is not supported by the active theme` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadStoreAsset(admin, {
      storeId,
      field,
      buffer,
      contentType: file.type,
      skipFieldAllowlist: true,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("[dashboard/assets POST]", err);
    const status =
      err?.message?.includes("Invalid") ||
      err?.message?.includes("Only PNG") ||
      err?.message?.includes("exceeds") ||
      err?.message?.includes("match declared")
        ? 400
        : 500;
    return NextResponse.json(
      { error: err?.message || "Failed to upload asset" },
      { status }
    );
  }
}
