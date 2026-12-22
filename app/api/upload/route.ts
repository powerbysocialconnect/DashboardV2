import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { checkStorageLimit, getStoreStorageUsedMb } from "@/lib/billing/usage";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { noteNonOwnerSave } from "@/lib/admin/editStoreServer";
import { isStallStore } from "@/lib/stalls/plans";
import { STALL_SETUP_NOT_BOOKED_ERROR } from "@/lib/stalls/setupService";
import { hasActiveStallSetupAccess } from "@/lib/stalls/setupServiceServer";
import {
  STALL_PHOTO_CACHE_CONTROL,
  STALL_PHOTO_VARIANT_WIDTHS,
  makeStallUploadFileName,
  stallPhotoVariantPath,
} from "@/lib/stalls/photoVariants";

export async function POST(req: NextRequest) {
  try {
    // 1. Authenticate the user (security check)
    const supabase = await createServerSupabaseClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Get the file from request
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const storeId = formData.get("storeId") as string | null;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "File exceeds 10MB limit" }, { status: 400 });
    }

    const adminSupabase = createAdminClient();
    let uploadStore: { id: string; owner_id: string | null } | null = null;

    if (storeId) {
      const { data: store } = await adminSupabase
        .from("stores")
        .select("id, owner_id, public_status, current_plan_name, lane")
        .eq("id", storeId)
        .maybeSingle();

      // Owners upload to their own store; platform admins may upload to any store
      // (admin "Edit this store"). The same plan storage limit applies to both.
      let isAdmin = false;
      let profileEmail: string | null = user.email ?? null;
      if (store && store.owner_id !== user.id) {
        const { data: profile } = await adminSupabase
          .from("profiles")
          .select("id, is_admin, email")
          .eq("id", user.id)
          .maybeSingle();
        isAdmin = Boolean(profile?.is_admin);
        profileEmail = profile?.email ?? user.email ?? null;
      }
      if (!store || (store.owner_id !== user.id && !isAdmin)) {
        return NextResponse.json({ error: "Forbidden: store not owned by user" }, { status: 403 });
      }
      if (isStallStore(store) && store.owner_id !== user.id) {
        const { active } = await hasActiveStallSetupAccess(adminSupabase, store.id, {
          id: user.id,
          email: profileEmail,
          is_admin: isAdmin,
        });
        if (!active) {
          return NextResponse.json({ error: STALL_SETUP_NOT_BOOKED_ERROR }, { status: 403 });
        }
      }
      uploadStore = store;
      if (store.public_status === "trashed") {
        return NextResponse.json({ error: "Store is in trash" }, { status: 403 });
      }

      const currentStorageMb = await getStoreStorageUsedMb(adminSupabase, storeId);
      const storageCheck = checkStorageLimit(
        resolveStorePlan(store).slug,
        currentStorageMb,
        file.size
      );
      if (!storageCheck.allowed) {
        return NextResponse.json(
          {
            error: storageCheck.message,
            code: storageCheck.code,
            limit: storageCheck.limit,
            used: storageCheck.used,
            plan: storageCheck.plan,
          },
          { status: storageCheck.status }
        );
      }
    }

    // 3. Prepare for upload
    const wantsSizes =
      formData.get("makeSizes") === "1" &&
      ["image/jpeg", "image/png", "image/webp"].includes(file.type);
    const buffer = Buffer.from(await file.arrayBuffer());
    const fileExt = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "bin";
    const baseId = `${Math.random().toString(36).substring(2)}-${Date.now()}`;
    const folderPrefix = storeId ? `stores/${storeId}` : user.id;

    // Zero-cost pre-resized WebP siblings (640w for cards on 3x phones, 1080w for item hero).
    // Generate and upload all variants BEFORE naming the base file with "-sz", so a sharp
    // or storage failure never leaves a srcSet pointing at missing files.
    let variantsReady = false;
    const uploadedVariantPaths: string[] = [];
    if (wantsSizes) {
      try {
        const sharpMod = await import("sharp");
        const sharp = sharpMod.default;
        const sizedFileName = makeStallUploadFileName(baseId, fileExt, true);
        const sizedFilePath = `${folderPrefix}/${sizedFileName}`;

        const prepared = await Promise.all(
          STALL_PHOTO_VARIANT_WIDTHS.map(async (width) => {
            const resized = await sharp(buffer)
              .rotate()
              .resize({ width, withoutEnlargement: true })
              .webp({ quality: 80 })
              .toBuffer();
            return {
              variantPath: stallPhotoVariantPath(sizedFilePath, width),
              resized,
            };
          })
        );

        const results = await Promise.all(
          prepared.map(async ({ variantPath, resized }) => {
            const { error: vErr } = await adminSupabase.storage
              .from("products")
              .upload(variantPath, resized, {
                contentType: "image/webp",
                cacheControl: STALL_PHOTO_CACHE_CONTROL,
                upsert: false,
              });
            if (!vErr) uploadedVariantPaths.push(variantPath);
            return { variantPath, error: vErr };
          })
        );

        const failed = results.filter((r) => r.error);
        if (failed.length === 0) {
          variantsReady = true;
        } else {
          console.warn(
            "[upload] variant upload failed, falling back to single file:",
            failed.map((f) => `${f.variantPath}: ${f.error?.message}`).join("; ")
          );
          if (uploadedVariantPaths.length > 0) {
            await adminSupabase.storage.from("products").remove(uploadedVariantPaths).catch(() => {});
          }
        }
      } catch (err) {
        console.warn("[upload] variant generation skipped:", err instanceof Error ? err.message : err);
      }
    }

    const fileName = makeStallUploadFileName(baseId, fileExt, variantsReady);
    const filePath = `${folderPrefix}/${fileName}`;

    const { error: uploadError } = await adminSupabase.storage
      .from("products")
      .upload(filePath, buffer, {
        contentType: file.type,
        cacheControl: STALL_PHOTO_CACHE_CONTROL,
        upsert: false
      });

    if (uploadError) {
      if (variantsReady && uploadedVariantPaths.length > 0) {
        await adminSupabase.storage.from("products").remove(uploadedVariantPaths).catch(() => {});
      }
      console.error("Storage upload error:", uploadError);
      return NextResponse.json({ error: "Storage upload failed" }, { status: 500 });
    }

    // 5. Get Public URL
    const { data: { publicUrl } } = adminSupabase.storage
      .from("products")
      .getPublicUrl(filePath);

    // Past the checks above, a non-owner can only be an admin. Logged only once the file is saved.
    await noteNonOwnerSave({
      userId: user.id,
      store: uploadStore,
      area: "Images",
      detail: "Uploaded an image",
      admin: adminSupabase,
    });

    return NextResponse.json({ url: publicUrl });

  } catch (err: any) {
    console.error("Internal upload error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
