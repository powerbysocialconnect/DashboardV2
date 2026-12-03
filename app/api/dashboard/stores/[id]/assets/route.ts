import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";

const ALLOWED_FIELDS = new Set(["logo", "hero", "hero_mobile"]);
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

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

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const field = String(formData.get("field") || "logo");

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }
    if (!ALLOWED_FIELDS.has(field)) {
      return NextResponse.json({ error: "Invalid asset field" }, { status: 400 });
    }
    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: "Only PNG, JPEG, or WebP images are allowed" },
        { status: 400 }
      );
    }

    const maxBytes = field === "logo" ? 5 * 1024 * 1024 : 8 * 1024 * 1024;
    if (file.size > maxBytes) {
      return NextResponse.json(
        { error: `File exceeds ${field === "logo" ? "5MB" : "8MB"} limit` },
        { status: 400 }
      );
    }

    const ext =
      file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const filePath = `${storeId}/${field}_${Date.now()}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    // Sniff magic bytes (never trust client-supplied Content-Type alone)
    const isPng =
      buffer.length >= 4 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    const isJpeg =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP";

    if (
      (file.type === "image/png" && !isPng) ||
      (file.type === "image/jpeg" && !isJpeg) ||
      (file.type === "image/webp" && !isWebp)
    ) {
      return NextResponse.json(
        { error: "File contents do not match declared image type" },
        { status: 400 }
      );
    }

    const { error: uploadError } = await admin.storage
      .from("store-images")
      .upload(filePath, buffer, {
        contentType: file.type,
        upsert: true,
        cacheControl: "3600",
      });

    if (uploadError) throw uploadError;

    const {
      data: { publicUrl },
    } = admin.storage.from("store-images").getPublicUrl(filePath);

    return NextResponse.json({ url: publicUrl, field });
  } catch (err: any) {
    console.error("[dashboard/assets POST]", err);
    return NextResponse.json(
      { error: err?.message || "Failed to upload asset" },
      { status: 500 }
    );
  }
}
