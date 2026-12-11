import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkStorageLimit, getStoreStorageUsedMb } from "@/lib/billing/usage";

export const THEME_ASSET_BUCKET = "store-images";
export const MAX_THEME_ASSET_BYTES = 4 * 1024 * 1024; // 4 MB (fits under Vercel's 4.5 MB request cap)

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export interface ThemeAssetValidationResult {
  ok: true;
  ext: string;
  contentType: string;
}

export interface ThemeAssetValidationError {
  ok: false;
  status: 400 | 413;
  error: string;
}

export function detectImageMagicBytes(
  buffer: Buffer
): "image/png" | "image/jpeg" | "image/webp" | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export function validateThemeAssetBuffer(opts: {
  buffer: Buffer;
  contentType: string;
  maxBytes?: number;
}): ThemeAssetValidationResult | ThemeAssetValidationError {
  const maxBytes = opts.maxBytes ?? MAX_THEME_ASSET_BYTES;
  const declared = (opts.contentType || "").toLowerCase().trim();

  if (declared === "image/svg+xml") {
    return {
      ok: false,
      status: 400,
      error: "SVG files are not allowed. Upload a PNG, JPEG, or WebP image.",
    };
  }

  const ext = ALLOWED_MIME_TO_EXT[declared];
  if (!ext) {
    return {
      ok: false,
      status: 400,
      error: "Only PNG, JPEG, or WebP images are allowed.",
    };
  }

  if (opts.buffer.byteLength <= 0) {
    return { ok: false, status: 400, error: "Uploaded file is empty." };
  }

  if (opts.buffer.byteLength > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      status: 413,
      error: `File exceeds the ${limitMb} MB size limit.`,
    };
  }

  const detected = detectImageMagicBytes(opts.buffer);
  if (!detected || detected !== declared) {
    return {
      ok: false,
      status: 400,
      error: "File contents do not match a valid PNG, JPEG, or WebP image.",
    };
  }

  return { ok: true, ext, contentType: declared };
}

/**
 * Builds a strictly scoped, random storage path inside the store's own folder:
 * `stores/<storeId>/theme/<safeSegment>_<uuid>.<ext>`
 */
export function buildThemeAssetStoragePath(opts: {
  storeId: string;
  sectionId?: string;
  fieldKey?: string;
  ext: string;
}): string {
  const safeStoreId = opts.storeId.replace(/[^a-zA-Z0-9-]/g, "");
  if (!safeStoreId) {
    throw new Error("Invalid storeId");
  }
  const rawLabel = `${opts.sectionId || "section"}_${opts.fieldKey || "image"}`
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 48);
  const safeLabel = rawLabel || "asset";
  const randomId = crypto.randomUUID().replace(/-/g, "");
  return `stores/${safeStoreId}/theme/${safeLabel}_${randomId}.${opts.ext}`;
}

export async function uploadThemeAsset(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    buffer: Buffer;
    contentType: string;
    sectionId?: string;
    fieldKey?: string;
    planSlug?: string | null;
    enforceStorageQuota?: boolean;
  }
): Promise<
  | { ok: true; url: string; path: string; bytes: number }
  | { ok: false; status: number; error: string; code?: string }
> {
  const validation = validateThemeAssetBuffer({
    buffer: opts.buffer,
    contentType: opts.contentType,
  });
  if (!validation.ok) {
    return validation;
  }

  if (opts.enforceStorageQuota) {
    const usedMb = await getStoreStorageUsedMb(admin, opts.storeId);
    const limitCheck = checkStorageLimit(opts.planSlug, usedMb, opts.buffer.byteLength);
    if (!limitCheck.allowed) {
      return {
        ok: false,
        status: limitCheck.status,
        error: limitCheck.message,
        code: limitCheck.code,
      };
    }
  }

  const storagePath = buildThemeAssetStoragePath({
    storeId: opts.storeId,
    sectionId: opts.sectionId,
    fieldKey: opts.fieldKey,
    ext: validation.ext,
  });

  const { error: uploadError } = await admin.storage
    .from(THEME_ASSET_BUCKET)
    .upload(storagePath, opts.buffer, {
      contentType: validation.contentType,
      upsert: false,
      cacheControl: "3600",
    });

  if (uploadError) {
    console.error("[themeAssetUpload] storage error:", uploadError);
    return {
      ok: false,
      status: 500,
      error: uploadError.message || "Failed to upload image.",
    };
  }

  const {
    data: { publicUrl },
  } = admin.storage.from(THEME_ASSET_BUCKET).getPublicUrl(storagePath);

  if (!publicUrl) {
    return {
      ok: false,
      status: 500,
      error: "Failed to resolve uploaded image URL.",
    };
  }

  return {
    ok: true,
    url: publicUrl,
    path: storagePath,
    bytes: opts.buffer.byteLength,
  };
}
