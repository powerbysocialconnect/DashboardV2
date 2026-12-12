import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkStorageLimit, getStoreStorageUsedMb } from "@/lib/billing/usage";
import { detectImageMagicBytes, THEME_ASSET_BUCKET } from "@/lib/themes/themeAssetUpload";
import { safePublicFetch } from "./linkFetcher";

const MAX_IMPORT_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB download cap per image

const MIME_TO_EXT: Record<"image/png" | "image/jpeg" | "image/webp", string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export interface RehostImageResult {
  ok: true;
  url: string;
  path: string;
  bytes: number;
  deduped: boolean;
}

export interface RehostImageError {
  ok: false;
  reason: string;
  quotaExceeded?: boolean;
}

/**
 * Downloads an external product image with SSRF protection, verifies magic bytes
 * (PNG/JPEG/WebP only; SVG rejected), enforces store plan storage quota, and uploads
 * to `store-images` under `stores/<storeId>/imports/<importId>/<sha256_16>.<ext>`.
 */
export async function rehostImportImage(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    importId: string;
    sourceUrl: string;
    planSlug: string;
    enforceStorageQuota: boolean;
    uploadedCache?: Map<string, string>;
  }
): Promise<RehostImageResult | RehostImageError> {
  const cached = opts.uploadedCache?.get(opts.sourceUrl);
  if (cached) {
    return { ok: true, url: cached, path: "", bytes: 0, deduped: true };
  }

  let res: Response;
  try {
    res = await safePublicFetch(opts.sourceUrl, {
      accept: "image/webp,image/jpeg,image/png,*/*;q=0.8",
      maxRetries: 1,
    });
  } catch (err: unknown) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "Could not download image.",
    };
  }

  if (!res.ok) {
    return { ok: false, reason: `Image could not be downloaded (status ${res.status}).` };
  }

  const contentLength = Number.parseInt(res.headers.get("content-length") || "", 10);
  if (Number.isFinite(contentLength) && contentLength > MAX_IMPORT_IMAGE_BYTES) {
    return { ok: false, reason: "Image is larger than 10 MB and was skipped." };
  }

  const arrayBuf = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  if (buffer.byteLength === 0) {
    return { ok: false, reason: "Downloaded image file was empty." };
  }
  if (buffer.byteLength > MAX_IMPORT_IMAGE_BYTES) {
    return { ok: false, reason: "Image is larger than 10 MB and was skipped." };
  }

  const detectedMime = detectImageMagicBytes(buffer);
  if (!detectedMime) {
    return { ok: false, reason: "Image format not supported (only PNG, JPEG, or WebP)." };
  }

  if (opts.enforceStorageQuota) {
    const usedMb = await getStoreStorageUsedMb(admin, opts.storeId);
    const additionalMb = buffer.byteLength / (1024 * 1024);
    const check = checkStorageLimit(opts.planSlug, usedMb, additionalMb);
    if (!check.allowed) {
      return {
        ok: false,
        reason: check.message || `Storage limit reached (${check.limit} MB on your plan).`,
        quotaExceeded: true,
      };
    }
  }

  const hash = crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 16);
  const ext = MIME_TO_EXT[detectedMime];
  const path = `stores/${opts.storeId}/imports/${opts.importId}/${hash}.${ext}`;

  const { error: uploadError } = await admin.storage
    .from(THEME_ASSET_BUCKET)
    .upload(path, buffer, {
      contentType: detectedMime,
      upsert: true,
      cacheControl: "31536000",
    });

  if (uploadError) {
    return { ok: false, reason: `Storage upload failed: ${uploadError.message}` };
  }

  const { data: pub } = admin.storage.from(THEME_ASSET_BUCKET).getPublicUrl(path);
  opts.uploadedCache?.set(opts.sourceUrl, pub.publicUrl);

  return {
    ok: true,
    url: pub.publicUrl,
    path,
    bytes: buffer.byteLength,
    deduped: false,
  };
}

/**
 * Removes all images uploaded by a given import under `stores/<storeId>/imports/<importId>/`
 * so Undo reclaims the store's storage quota.
 */
export async function deleteImportedImages(
  admin: SupabaseClient,
  storeId: string,
  importId: string
): Promise<number> {
  const prefix = `stores/${storeId}/imports/${importId}`;
  let removed = 0;

  // Paginate list in batches of 100
  while (true) {
    const { data: files, error } = await admin.storage
      .from(THEME_ASSET_BUCKET)
      .list(prefix, { limit: 100 });
    if (error || !files || files.length === 0) break;

    const paths = files.map((f) => `${prefix}/${f.name}`);
    const { error: remErr } = await admin.storage.from(THEME_ASSET_BUCKET).remove(paths);
    if (remErr) break;
    removed += paths.length;
    if (files.length < 100) break;
  }

  return removed;
}
