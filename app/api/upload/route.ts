import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { checkStorageLimit, getStoreStorageUsedMb } from "@/lib/billing/usage";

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

    if (storeId) {
      const { data: store } = await adminSupabase
        .from("stores")
        .select("id, owner_id, public_status, current_plan_name")
        .eq("id", storeId)
        .maybeSingle();

      if (!store || store.owner_id !== user.id) {
        return NextResponse.json({ error: "Forbidden: store not owned by user" }, { status: 403 });
      }
      if (store.public_status === "trashed") {
        return NextResponse.json({ error: "Store is in trash" }, { status: 403 });
      }

      const { data: ownerProfile } = await adminSupabase
        .from("profiles")
        .select("subscription_plan")
        .eq("id", store.owner_id)
        .maybeSingle();

      const currentStorageMb = await getStoreStorageUsedMb(adminSupabase, storeId);
      const storageCheck = checkStorageLimit(
        ownerProfile?.subscription_plan ?? store.current_plan_name,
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
    const buffer = Buffer.from(await file.arrayBuffer());
    const fileExt = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "bin";
    const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`;
    const filePath = storeId ? `stores/${storeId}/${fileName}` : `${user.id}/${fileName}`;
    
    const { data, error: uploadError } = await adminSupabase.storage
      .from("products")
      .upload(filePath, buffer, {
        contentType: file.type,
        upsert: false
      });

    if (uploadError) {
      console.error("Storage upload error:", uploadError);
      return NextResponse.json({ error: "Storage upload failed" }, { status: 500 });
    }

    // 5. Get Public URL
    const { data: { publicUrl } } = adminSupabase.storage
      .from("products")
      .getPublicUrl(filePath);

    return NextResponse.json({ url: publicUrl });

  } catch (err: any) {
    console.error("Internal upload error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
