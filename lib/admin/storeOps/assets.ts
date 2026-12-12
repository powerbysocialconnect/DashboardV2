import type { SupabaseClient } from "@supabase/supabase-js";

const ALLOWED_FIELDS = new Set(["logo", "favicon", "hero", "hero_mobile"]);

/** Per-field upload size caps in bytes. The browser icon is tiny, so it gets a small cap. */
export function maxBytesForAssetField(field: string): number {
  if (field === "favicon") return 1024 * 1024;
  if (field === "logo") return 5 * 1024 * 1024;
  return 8 * 1024 * 1024;
}
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

export function validateStoreAsset(opts: {
  field: string;
  buffer: Buffer;
  contentType: string;
  skipFieldAllowlist?: boolean;
}) {
  const { field, buffer, contentType, skipFieldAllowlist } = opts;

  if (!skipFieldAllowlist && !ALLOWED_FIELDS.has(field)) {
    throw new Error("Invalid asset field (must be logo, favicon, hero, or hero_mobile)");
  }
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(field)) {
    throw new Error("Invalid asset field name");
  }
  if (!ALLOWED_MIME.has(contentType)) {
    throw new Error("Only PNG, JPEG, or WebP images are allowed");
  }

  const maxBytes = maxBytesForAssetField(field);
  if (buffer.byteLength > maxBytes) {
    throw new Error(`File exceeds ${Math.round(maxBytes / (1024 * 1024))}MB limit`);
  }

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
    (contentType === "image/png" && !isPng) ||
    (contentType === "image/jpeg" && !isJpeg) ||
    (contentType === "image/webp" && !isWebp)
  ) {
    throw new Error("File contents do not match declared image type");
  }
}

export async function uploadStoreAsset(
  adminSupabase: SupabaseClient,
  opts: {
    storeId: string;
    field: string;
    buffer: Buffer;
    contentType: string;
    skipFieldAllowlist?: boolean;
  }
): Promise<{ url: string; field: string }> {
  const { storeId, field, buffer, contentType, skipFieldAllowlist } = opts;
  validateStoreAsset({ field, buffer, contentType, skipFieldAllowlist });

  const ext =
    contentType === "image/png"
      ? "png"
      : contentType === "image/webp"
      ? "webp"
      : "jpg";
  const filePath = `${storeId}/${field}_${Date.now()}.${ext}`;

  const { error: uploadError } = await adminSupabase.storage
    .from("store-images")
    .upload(filePath, buffer, {
      contentType,
      upsert: true,
      cacheControl: "3600",
    });

  if (uploadError) throw uploadError;

  const {
    data: { publicUrl },
  } = adminSupabase.storage.from("store-images").getPublicUrl(filePath);

  return { url: publicUrl, field };
}
