/** Browser side of a buyer report, shared by the stall sheet and the store form. */
export const MAX_REPORT_PHOTOS = 3;
const MAX_IMAGE_DIM = 1400;

export async function compressReportPhoto(file: File): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) return file;
  if (file.size <= 160 * 1024 && (file.type === "image/jpeg" || file.type === "image/webp")) {
    return file;
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(img.width, img.height, 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        // JPEG has no see-through: without this, clear parts of a PNG come out black.
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, "") || "report-photo";
            resolve(new File([blob], `${baseName}.jpg`, { type: "image/jpeg" }));
          },
          "image/jpeg",
          0.8
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export interface BuyerReport {
  storeId: string;
  productId?: string | null;
  reason: string;
  details: string;
  orderNumber: string;
  reporterEmail: string;
  files: File[];
}

/** Uploads the photos, then sends the report. Answers with the message to show when it fails. */
export async function sendBuyerReport(report: BuyerReport): Promise<{ ok: true } | { ok: false; error: string }> {
  const { storeId, productId, files, ...fields } = report;
  try {
    const photoUrls: string[] = [];
    for (const file of files) {
      const form = new FormData();
      form.append("storeId", storeId);
      form.append("file", file);
      const res = await fetch("/api/storefront/stalls/report/upload", { method: "POST", body: form });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || typeof json.url !== "string") {
        return { ok: false, error: json.error || "Could not upload photo. Please try again." };
      }
      photoUrls.push(json.url);
    }
    const res = await fetch("/api/storefront/stalls/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId, productId: productId || null, ...fields, photoUrls }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json.error || "Could not send report. Please try again." };
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error while sending report." };
  }
}
