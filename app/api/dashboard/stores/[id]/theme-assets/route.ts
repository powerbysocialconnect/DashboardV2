import { NextRequest, NextResponse } from "next/server";
import { noteNonOwnerSave } from "@/lib/admin/editStoreServer";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { uploadThemeAsset } from "@/lib/themes/themeAssetUpload";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import { isStallStore } from "@/lib/stalls/plans";
import {
  doesSetupRequestAllowStyling,
  STALL_SETUP_NOT_BOOKED_ERROR,
  STALL_SETUP_STYLING_LOCKED_ERROR,
} from "@/lib/stalls/setupService";
import { hasActiveStallSetupAccess } from "@/lib/stalls/setupServiceServer";

/**
 * POST /api/dashboard/stores/[id]/theme-assets
 * Owner (or admin) uploads an image for any theme editor field (logo, hero, banners, repeaters).
 *
 * Security:
 *  - Verifies signed-in user owns storeId (or is_admin)
 *  - Server-side MIME + magic-byte validation (PNG/JPEG/WebP only; SVG rejected)
 *  - 5 MB file size limit + store plan storage quota check
 *  - Random UUID filename forced under `stores/<storeId>/theme/...` in `store-images`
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

    const admin = createAdminClient();
    const [{ data: store }, { data: profile }] = await Promise.all([
      admin
        .from("stores")
        .select("id, owner_id, public_status, current_plan_name, lane")
        .eq("id", storeId)
        .maybeSingle(),
      admin.from("profiles").select("is_admin, email").eq("id", user.id).maybeSingle(),
    ]);

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const isAdmin = profile?.is_admin === true;
    if (store.owner_id !== user.id && !isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (store.public_status === "trashed" && !isAdmin) {
      return NextResponse.json({ error: "Store is in trash" }, { status: 403 });
    }

    if (isStallStore(store) && store.owner_id !== user.id) {
      const { active, request: setupRequest } = await hasActiveStallSetupAccess(admin, store.id, {
        id: user.id,
        email: profile?.email ?? user.email ?? null,
        is_admin: isAdmin,
      });
      if (!active) {
        return NextResponse.json({ error: STALL_SETUP_NOT_BOOKED_ERROR }, { status: 403 });
      }
      if (!doesSetupRequestAllowStyling(setupRequest)) {
        return NextResponse.json(
          { error: STALL_SETUP_STYLING_LOCKED_ERROR, code: "STALL_SETUP_STYLING_LOCKED" },
          { status: 403 }
        );
      }
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const sectionId = String(formData.get("sectionId") || "section");
    const fieldKey = String(formData.get("fieldKey") || formData.get("field") || "image");

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const entitlements = await getStoreEntitlements(
      admin,
      storeId,
      resolveStorePlan(store).slug
    );

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadThemeAsset(admin, {
      storeId,
      buffer,
      contentType: file.type,
      sectionId,
      fieldKey,
      planSlug: entitlements.planSlug,
      enforceStorageQuota: !isAdmin,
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
        actor_role: isAdmin ? "admin" : "merchant",
        section_id: sectionId,
        field_key: fieldKey,
        path: result.path,
        bytes: result.bytes,
      },
      performed_by: user.id,
    });

    await noteNonOwnerSave({ userId: user.id, store, area: "Images", detail: "Uploaded a section image", admin });
    return NextResponse.json({
      url: result.url,
      path: result.path,
      bytes: result.bytes,
    });
  } catch (err: unknown) {
    console.error("[dashboard/theme-assets POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to upload image" },
      { status: 500 }
    );
  }
}
