/** Gets a chosen picture ready to send: smaller than 4 MB, longest side about 2000 px, always a JPG. */
export const PHOTO_LIMIT = 4 * 1024 * 1024;
const LONGEST = 2000;

export class PhotoProblem extends Error {}

const looksHeic = (file: File) => /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);

async function decode(file: File): Promise<{ draw: CanvasImageSource; width: number; height: number; free: () => void }> {
  try {
    const bitmap = await createImageBitmap(file);
    return { draw: bitmap, width: bitmap.width, height: bitmap.height, free: () => bitmap.close() };
  } catch {
    // Older browsers: fall back to an image element.
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { draw: img, width: img.naturalWidth, height: img.naturalHeight, free: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new PhotoProblem(
      looksHeic(file)
        ? "This browser cannot open that photo type. Save it as a JPG or PNG and choose it again."
        : "That file is not a photo we can use. Please choose a JPG, PNG or WebP."
    );
  }
}

export async function preparePhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") && !looksHeic(file)) {
    throw new PhotoProblem("That file is not a photo we can use. Please choose a JPG, PNG or WebP.");
  }
  if (file.size > 40 * 1024 * 1024) throw new PhotoProblem("That photo is far too large. Please choose one under 40 MB.");
  const image = await decode(file);
  try {
    const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new PhotoProblem("Your browser could not prepare that photo.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image.draw, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.72, 0.58, 0.45]) {
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", quality));
      if (blob && blob.size <= PHOTO_LIMIT) return blob;
    }
    throw new PhotoProblem("That photo is too large even after shrinking. Please choose a smaller one.");
  } finally {
    image.free();
  }
}
