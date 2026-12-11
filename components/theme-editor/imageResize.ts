/**
 * Client-side image validation and resizing for the PixeoCommerce Theme Editor.
 *
 * Reuses the MerchantBrandingCard WebP downscaling strategy:
 *  - Logo: maxWidth 1000px
 *  - Mobile hero/banner: maxWidth 1080px
 *  - Desktop banners / heroes / gallery / repeater images: maxWidth 1920px
 *
 * SVG is intentionally rejected (no unsanitized SVG uploads).
 */

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB before resize

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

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
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `File is too large (${sizeMb} MB). Maximum size is 5 MB.`;
  }
  return null;
}

export async function downscaleImageToWebP(file: File, maxWidth: number): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return file;
  }

  return new Promise((resolve) => {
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
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const base = file.name.replace(/\.[^.]+$/, "") || "image";
          resolve(new File([blob], `${base}.webp`, { type: "image/webp" }));
        },
        "image/webp",
        0.88
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
