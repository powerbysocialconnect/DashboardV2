"use client";

import { useState } from "react";
import { DashIcon } from "@/components/stalls/StallIcon";
import { moveInList, useReorder } from "@/components/stalls/useReorder";
import { downscaleImageToWebP, MAX_RAW_IMAGE_INPUT_BYTES } from "@/components/theme-editor/imageResize";
import { checkStallImageDimensions, STALL_IMAGE_SPECS, type StallImageWarning } from "@/lib/stalls/imageSpecs";
import { StallImageSizeGuide, StallImageWarnings } from "@/components/theme-editor/StallImageSizeGuide";

/** Sharp enough for a full-width photo on any phone, small enough to upload on mobile data. */
const PHOTO_MAX_WIDTH = 1600;

function readPhotoSize(file: File): Promise<{ width: number; height: number } | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

async function uploadPhoto(storeId: string, original: File): Promise<string> {
  if (!original.type.startsWith("image/") || original.type === "image/svg+xml") {
    throw new Error(`${original.name} is not a photo.`);
  }
  if (original.size > MAX_RAW_IMAGE_INPUT_BYTES) throw new Error(`${original.name} is larger than 25 MB.`);
  const file = await downscaleImageToWebP(original, PHOTO_MAX_WIDTH);
  const form = new FormData();
  form.set("file", file);
  form.set("storeId", storeId);
  form.set("makeSizes", "1");
  const res = await fetch("/api/upload", { method: "POST", body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || typeof json.url !== "string") {
    throw new Error(
      json.error === "Unsupported file type"
        ? `${original.name} is a file type we cannot use. Choose a JPEG, PNG or WebP photo.`
        : `${original.name} did not upload. Please try again.`
    );
  }
  return json.url;
}

/** Item photos: camera or gallery, shrunk on the phone before upload, dragged into order. */
export function StallPhotos({
  storeId,
  photos,
  max,
  onChange,
  onBusy,
}: {
  storeId: string;
  photos: string[];
  max: number;
  onChange: (update: (photos: string[]) => string[]) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<StallImageWarning[]>([]);
  const { gripProps, rowProps } = useReorder("item-photos", photos.length, (from, to) =>
    onChange((list) => moveInList(list, from, to))
  );
  const free = Math.max(0, max - photos.length - uploading);

  async function addFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (files.length === 0) return;
    const chosen = files.slice(0, free);
    const problems: string[] = [];
    const dimWarnings: StallImageWarning[] = [];
    if (files.length > free) problems.push(`Your plan has room for ${max} photos, so ${files.length - free} were left out.`);
    setError(null);
    setWarnings([]);
    setUploading(chosen.length);
    onBusy(true);
    // One at a time keeps the order chosen and is kinder to a phone's memory.
    for (const [index, file] of chosen.entries()) {
      try {
        const dims = await readPhotoSize(file);
        if (dims) {
          for (const w of checkStallImageDimensions(dims.width, dims.height, STALL_IMAGE_SPECS.itemPhoto)) {
            if (!dimWarnings.some((existing) => existing.code === w.code && existing.message === w.message)) {
              dimWarnings.push(w);
            }
          }
        }
        const url = await uploadPhoto(storeId, file);
        onChange((list) => [...list, url].slice(0, max));
      } catch (cause) {
        problems.push(cause instanceof Error ? cause.message : `${file.name} did not upload.`);
      }
      setUploading(chosen.length - index - 1);
    }
    onBusy(false);
    if (dimWarnings.length > 0) setWarnings(dimWarnings);
    if (problems.length > 0) setError(problems.join(" "));
  }

  const fileInput = (camera: boolean) => (
    <input
      type="file"
      accept="image/*"
      className="sr-only"
      multiple={!camera}
      capture={camera ? "environment" : undefined}
      disabled={uploading > 0}
      onChange={(e) => void addFiles(e.target)}
    />
  );

  return (
    <section className="pc-sd-card">
      <div className="pc-sd-photo-head">
        <h2>Photos</h2>
        <small>
          {photos.length} of {max}
        </small>
      </div>
      <p className="pc-sd-hint">Up to {max} photos. Drag to reorder. The first photo is the cover.</p>
      <StallImageSizeGuide spec={STALL_IMAGE_SPECS.itemPhoto} compact />
      {warnings.length > 0 ? <StallImageWarnings warnings={warnings} /> : null}
      {free > 0 ? (
        <label className={`pc-sd-btn pc-sd-camera${uploading > 0 ? " is-off" : ""}`}>
          {fileInput(true)}
          <DashIcon name="camera" />
          <span>Take a photo</span>
        </label>
      ) : null}
      <div className="pc-sd-photos">
        {photos.map((src, index) => (
          <figure key={src} className="pc-sd-photo" {...rowProps(index)}>
            <img src={src} alt={`Item photo ${index + 1}`} draggable={false} />
            {index === 0 ? <span className="pc-sd-cover">Cover</span> : null}
            <div className="pc-sd-photo-controls">
              <button {...gripProps(index, `photo ${index + 1}`)}>
                <DashIcon name="grip" />
              </button>
              <button
                type="button"
                className="pc-sd-icon-btn"
                aria-label={`Remove photo ${index + 1}`}
                onClick={() => onChange((list) => list.filter((url) => url !== src))}
              >
                <DashIcon name="trash" />
              </button>
            </div>
          </figure>
        ))}
        {Array.from({ length: uploading }, (_, i) => (
          <div key={`up-${i}`} className="pc-sd-btn pc-sd-photo-slot is-off">
            <span className="pc-sd-spinner" />
            <span>Uploading</span>
          </div>
        ))}
        {Array.from({ length: free }, (_, i) => {
          const slot = photos.length + uploading + i + 1;
          return (
            <label
              key={`slot-${slot}`}
              className={`pc-sd-btn pc-sd-photo-slot${uploading > 0 ? " is-off" : ""}${i > 0 ? " is-extra" : ""}`}
            >
              {fileInput(false)}
              <DashIcon name="plus" />
              <span>{i === 0 ? "Add photo" : `Slot ${slot}`}</span>
            </label>
          );
        })}
      </div>
      <p className={error ? "pc-sd-hint is-error" : "sr-only"} role="status">
        {error ?? (uploading > 0 ? `Uploading ${uploading} photos` : "")}
      </p>
    </section>
  );
}
