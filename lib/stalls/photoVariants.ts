/**
 * Zero-cost responsive image variants for stall photos.
 *
 * New uploads made via /api/upload with makeSizes=1 are saved with a "-sz"
 * filename marker (e.g. abc123-1797920000-sz.webp) plus pre-resized sibling
 * WebP files in the same Storage folder:
 *   abc123-1797920000-sz-w640.webp
 *   abc123-1797920000-sz-w1080.webp
 *
 * Legacy photos without the "-sz" marker return undefined from
 * stallPhotoSrcSet() so they never produce 404 requests.
 */

export const STALL_PHOTO_VARIANT_WIDTHS = [640, 1080] as const;
export const STALL_PHOTO_FULL_WIDTH = 1600;
export const STALL_PHOTO_CACHE_CONTROL = "31536000";

const MARKER_RE = /-sz\.(webp|jpe?g|png)$/i;

export function hasStallPhotoVariants(url: string | null | undefined): boolean {
  if (!url) return false;
  const clean = url.split("?")[0].split("#")[0];
  return MARKER_RE.test(clean);
}

export function stallPhotoVariantPath(basePath: string, width: number): string {
  return basePath.replace(/\.(webp|jpe?g|png)$/i, `-w${width}.webp`);
}

export function stallPhotoVariantUrl(url: string, width: number): string {
  const [withoutHash, hash = ""] = url.split("#");
  const [base, query = ""] = withoutHash.split("?");
  if (!MARKER_RE.test(base)) return url;
  const nextBase = stallPhotoVariantPath(base, width);
  return `${nextBase}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
}

/**
 * Returns a responsive srcSet string when the image URL carries the "-sz"
 * marker confirming sibling WebP copies exist in Storage.
 */
export function stallPhotoSrcSet(url: string | null | undefined): string | undefined {
  if (!url || !hasStallPhotoVariants(url)) return undefined;
  const parts = STALL_PHOTO_VARIANT_WIDTHS.map((w) => `${stallPhotoVariantUrl(url, w)} ${w}w`);
  parts.push(`${url} ${STALL_PHOTO_FULL_WIDTH}w`);
  return parts.join(", ");
}

/**
 * Builds the base filename (without folder) for a newly uploaded stall photo.
 * Passing withVariants=true appends "-sz" so storefronts know sibling sizes exist.
 */
export function makeStallUploadFileName(baseId: string, ext: string, withVariants: boolean): string {
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, "") || "bin";
  return `${baseId}${withVariants ? "-sz" : ""}.${safeExt}`;
}
