/**
 * Client-side image validation and resizing for the PixeoCommerce Theme Editor.
 *
 * Reuses the MerchantBrandingCard downscaling strategy with Safari WebP fallback:
 *  - Logo: maxWidth 1000px
 *  - Mobile hero/banner: maxWidth 1080px
 *  - Desktop banners / heroes / gallery / repeater images: maxWidth 1920px
 *
 * Safari does not support canvas.toBlob("image/webp") and silently returns image/png.
 * Always use the returned blob.type for the File MIME type and extension, and fall
 * back to JPEG compression if a Safari PNG exceeds the 4 MB upload cap.
 *
 * SVG is intentionally rejected (no unsanitized SVG uploads).
 */

export const MAX_IMAGE_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB resized upload cap (fits under Vercel's 4.5 MB request cap)
export const MAX_RAW_IMAGE_INPUT_BYTES = 25 * 1024 * 1024; // 25 MB raw input cap so phone photos can shrink down before upload

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const MIME_TO_EXT: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};

export type ImageUploadPreset = "logo" | "mobile" | "banner";

export function maxWidthForPreset(preset: ImageUploadPreset): number {
  switch (preset) {
    case "logo":
      return 1000;
    case "mobile":
      return 1080;
    case "banner":
    default:
      return 1920;
  }
}

export function inferImagePreset(fieldKey: string, sectionId?: string): ImageUploadPreset {
  const k = fieldKey.toLowerCase();
  const s = (sectionId || "").toLowerCase();
  if (k.includes("logo") || k.includes("wordmark") || s === "logo_cloud") {
    return "logo";
  }
  if (k.includes("mobile")) {
    return "mobile";
  }
  return "banner";
}

export function extensionForImageMime(mime: string): string | null {
  return MIME_TO_EXT[(mime || "").toLowerCase()] ?? null;
}

export function validateClientImageFile(file: File): string | null {
  if (!file) return "No file selected.";

  const mime = (file.type || "").toLowerCase();
  if (mime === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
    return "SVG files are not allowed. Upload a PNG, JPEG, or WebP image.";
  }
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    return "Only PNG, JPEG, or WebP images are allowed.";
  }
  if (file.size <= 0) {
    return "Selected file is empty.";
  }
  if (file.size > MAX_RAW_IMAGE_INPUT_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `File is too large (${sizeMb} MB). Maximum original file size is 25 MB.`;
  }
  return null;
}

export type CanvasToBlobFn = (mimeType: string, quality?: number) => Promise<Blob | null>;

/**
 * Encodes a resized canvas into an allowed File whose MIME type and extension
 * match the actual blob returned by the browser (handling Safari's PNG fallback
 * and re-encoding to JPEG if the PNG exceeds maxBytes).
 */
export async function encodeCanvasToAllowedFile(
  toBlob: CanvasToBlobFn,
  originalFile: File,
  maxBytes: number = MAX_IMAGE_UPLOAD_BYTES
): Promise<File> {
  const base = originalFile.name.replace(/\.[^.]+$/, "") || "image";

  const makeFileFromBlob = (blob: Blob | null): File | null => {
    if (!blob || blob.size <= 0) return null;
    const actualType = (blob.type || "").toLowerCase();
    const ext = extensionForImageMime(actualType);
    if (!ext) return null;
    return new File([blob], `${base}.${ext}`, { type: actualType });
  };

  const primary = makeFileFromBlob(await toBlob("image/webp", 0.88));
  if (primary && primary.size <= maxBytes) {
    return primary;
  }

  // Safari falls back to image/png which can exceed maxBytes for photos — retry as JPEG.
  for (const quality of [0.86, 0.74]) {
    const jpeg = makeFileFromBlob(await toBlob("image/jpeg", quality));
    if (jpeg && jpeg.size <= maxBytes) {
      return jpeg;
    }
  }

  if (originalFile.size <= maxBytes && ALLOWED_IMAGE_MIME_TYPES.has((originalFile.type || "").toLowerCase())) {
    return originalFile;
  }

  const limitMb = Math.round(maxBytes / (1024 * 1024));
  throw new Error(
    `Image exceeds the ${limitMb} MB upload limit after resizing. Please choose a smaller image.`
  );
}

export async function downscaleImageToWebP(file: File, maxWidth: number): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return file;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
          reject(new Error("Image exceeds the 4 MB upload limit and could not be resized in this browser."));
        } else {
          resolve(file);
        }
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);

      const toBlob: CanvasToBlobFn = (mimeType, quality) =>
        new Promise((res) => {
          canvas.toBlob((blob) => res(blob), mimeType, quality);
        });

      void encodeCanvasToAllowedFile(toBlob, file, MAX_IMAGE_UPLOAD_BYTES)
        .then(resolve)
        .catch(reject);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
        reject(new Error("Image exceeds the 4 MB upload limit and could not be decoded for resizing."));
      } else {
        resolve(file);
      }
    };

    img.src = objectUrl;
  });
}

/**
 * Browser icon: fit the picture inside a 256 x 256 transparent square and save it as
 * PNG (every browser shows PNG icons; WebP icons are not shown everywhere).
 */
export async function makeBrowserIconPng(file: File, size = 256): Promise<File> {
  if (typeof window === "undefined") return file;
  const problem = validateClientImageFile(file);
  if (problem) throw new Error(problem);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    const url = URL.createObjectURL(file);
    el.onload = () => {
      URL.revokeObjectURL(url);
      resolve(el);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("We could not read that picture. Try a PNG, JPEG or WebP file."));
    };
    el.src = url;
  });

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot resize pictures.");
  const scale = Math.min(size / img.width, size / img.height);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  ctx.drawImage(img, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), "image/png"));
  if (!blob || blob.type !== "image/png") throw new Error("We could not prepare the browser icon.");
  return new File([blob], "browser-icon.png", { type: "image/png" });
}
