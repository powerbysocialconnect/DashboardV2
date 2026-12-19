"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImageIcon, LayoutGrid, Loader2, Plus, SlidersHorizontal, Trash2, Upload } from "lucide-react";
import { ui } from "@/components/dashboard/dashboard-shell";
import type { PartEditorProps } from "./shared";
import {
  MAX_GALLERY_PHOTOS,
  cleanGallery,
  type GalleryColumns,
  type GalleryLayout,
  type GalleryPart,
  type GalleryPhoto,
} from "@/lib/pages/parts/gallery";

function makePhotoId(): string {
  return `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function GalleryEditor({ part, onChange, storeId }: PartEditorProps) {
  const gallery = cleanGallery(part as unknown as Record<string, unknown>);
  const [busyPhotoId, setBusyPhotoId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const singleInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const bulkInput = useRef<HTMLInputElement | null>(null);

  const update = (patch: Partial<GalleryPart>) => {
    onChange(cleanGallery({ ...gallery, ...patch }) as unknown as PartEditorProps["part"]);
  };

  const updatePhoto = (photoId: string, patch: Partial<GalleryPhoto>) => {
    update({
      photos: gallery.photos.map((p) => (p.id === photoId ? { ...p, ...patch } : p)),
    });
  };

  const movePhoto = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= gallery.photos.length) return;
    const next = [...gallery.photos];
    [next[index], next[target]] = [next[target], next[index]];
    update({ photos: next });
  };

  const removePhoto = (photoId: string) => {
    const remaining = gallery.photos.filter((p) => p.id !== photoId);
    update({
      photos: remaining.length > 0 ? remaining : [{ id: makePhotoId(), url: "", alt: "", caption: "" }],
    });
  };

  const addEmptySlot = () => {
    if (gallery.photos.length >= MAX_GALLERY_PHOTOS) return;
    update({
      photos: [...gallery.photos, { id: makePhotoId(), url: "", alt: "", caption: "" }],
    });
  };

  async function uploadFile(file: File): Promise<string> {
    const fd = new FormData();
    fd.append("file", file);
    if (storeId) fd.append("storeId", storeId);
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.url) {
      throw new Error(data?.error || "The photo did not upload.");
    }
    return String(data.url);
  }

  async function handleSingleUpload(photo: GalleryPhoto, file: File) {
    setBusyPhotoId(photo.id);
    setError(null);
    try {
      const url = await uploadFile(file);
      const fallbackAlt = file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
      updatePhoto(photo.id, {
        url,
        alt: photo.alt || fallbackAlt,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The photo did not upload.");
    } finally {
      setBusyPhotoId(null);
    }
  }

  async function handleBulkUpload(files: FileList) {
    const slotsLeft = MAX_GALLERY_PHOTOS - gallery.photos.filter((p) => p.url).length;
    if (slotsLeft <= 0) {
      setError(`You can add up to ${MAX_GALLERY_PHOTOS} photos.`);
      return;
    }
    const chosen = Array.from(files).slice(0, slotsLeft);
    if (chosen.length === 0) return;

    setBulkBusy(true);
    setError(null);
    try {
      const uploaded: GalleryPhoto[] = [];
      for (const file of chosen) {
        const url = await uploadFile(file);
        const fallbackAlt = file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
        uploaded.push({
          id: makePhotoId(),
          url,
          alt: fallbackAlt,
          caption: "",
        });
      }
      const existingWithImages = gallery.photos.filter((p) => p.url);
      const merged = [...existingWithImages, ...uploaded].slice(0, MAX_GALLERY_PHOTOS);
      update({ photos: merged });
    } catch (e) {
      setError(e instanceof Error ? e.message : "One or more photos did not upload.");
    } finally {
      setBulkBusy(false);
    }
  }

  const pid = gallery.id;

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor={`${pid}-heading`} className={ui.label}>
          Heading (optional)
        </label>
        <input
          id={`${pid}-heading`}
          className={ui.input}
          value={gallery.heading}
          placeholder="e.g. Behind the scenes"
          onChange={(e) => update({ heading: e.target.value })}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <fieldset>
          <legend className={ui.label}>How should the photos show?</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { value: "grid", label: "Grid", icon: <LayoutGrid className="h-4 w-4" /> },
                { value: "slider", label: "Swipe slider", icon: <SlidersHorizontal className="h-4 w-4" /> },
              ] as { value: GalleryLayout; label: string; icon: React.ReactNode }[]
            ).map((opt) => {
              const active = gallery.layout === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => update({ layout: opt.value })}
                  className={`${ui.button} ${active ? "!border-[#141312] !bg-[#141312] !text-white" : ""}`}
                >
                  {opt.icon}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        {gallery.layout === "grid" && (
          <fieldset>
            <legend className={ui.label}>Photos per row on desktop</legend>
            <div className="flex flex-wrap gap-2">
              {([2, 3, 4] as GalleryColumns[]).map((cols) => {
                const active = gallery.columns === cols;
                return (
                  <button
                    key={cols}
                    type="button"
                    aria-pressed={active}
                    onClick={() => update({ columns: cols })}
                    className={`${ui.button} ${active ? "!border-[#141312] !bg-[#141312] !text-white" : ""}`}
                  >
                    {cols} across
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#141312]">
        <input
          type="checkbox"
          checked={gallery.lightbox}
          onChange={(e) => update({ lightbox: e.target.checked })}
          className="h-4 w-4 rounded border-[#CFC8C0] accent-[#141312]"
        />
        <span>Let visitors tap any photo to see it bigger</span>
      </label>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={ui.label}>
            Photos ({gallery.photos.length} of {MAX_GALLERY_PHOTOS})
          </span>
          <button
            type="button"
            className={ui.button}
            disabled={bulkBusy || gallery.photos.filter((p) => p.url).length >= MAX_GALLERY_PHOTOS}
            onClick={() => bulkInput.current?.click()}
          >
            {bulkBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Upload multiple photos
          </button>
          <input
            ref={bulkInput}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              if (e.target.files?.length) void handleBulkUpload(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        <div className="space-y-3">
          {gallery.photos.map((photo, index) => {
            const isBusy = busyPhotoId === photo.id;
            return (
              <div
                key={photo.id}
                className="rounded-xl border border-[#E5E0DA] bg-[#FAFAFA] p-3.5 sm:p-4"
              >
                <div className="flex flex-wrap items-start gap-4">
                  <div className="flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E5E0DA] bg-[#F5F3F1]">
                    {photo.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photo.url} alt={photo.alt || ""} className="h-full w-full object-cover" />
                    ) : (
                      <ImageIcon className="h-5 w-5 text-[#756D67]" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={ui.button}
                          disabled={isBusy}
                          onClick={() => singleInputs.current[photo.id]?.click()}
                        >
                          {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                          {photo.url ? "Change photo" : "Add photo"}
                        </button>
                        <input
                          ref={(el) => {
                            singleInputs.current[photo.id] = el;
                          }}
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          tabIndex={-1}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) void handleSingleUpload(photo, f);
                          }}
                        />
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Move photo ${index + 1} up`}
                          disabled={index === 0}
                          onClick={() => movePhoto(index, -1)}
                          className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-[#EDE9E5] disabled:opacity-30"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move photo ${index + 1} down`}
                          disabled={index === gallery.photos.length - 1}
                          onClick={() => movePhoto(index, 1)}
                          className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-[#EDE9E5] disabled:opacity-30"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove photo ${index + 1}`}
                          onClick={() => removePhoto(photo.id)}
                          className="flex h-9 w-9 items-center justify-center rounded-md text-[#A32929] hover:bg-[#FBEAEA]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor={`${pid}-cap-${photo.id}`} className="mb-1 block text-xs font-medium text-[#6B625D]">
                          Caption (optional)
                        </label>
                        <input
                          id={`${pid}-cap-${photo.id}`}
                          className={ui.input}
                          value={photo.caption}
                          placeholder="Short note under the photo"
                          onChange={(e) => updatePhoto(photo.id, { caption: e.target.value })}
                        />
                      </div>
                      {photo.url && (
                        <div>
                          <label htmlFor={`${pid}-alt-${photo.id}`} className="mb-1 block text-xs font-medium text-[#6B625D]">
                            Describe the photo (optional)
                          </label>
                          <input
                            id={`${pid}-alt-${photo.id}`}
                            className={ui.input}
                            value={photo.alt}
                            placeholder="For screen readers"
                            onChange={(e) => updatePhoto(photo.id, { alt: e.target.value })}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className={ui.button}
          disabled={gallery.photos.length >= MAX_GALLERY_PHOTOS}
          onClick={addEmptySlot}
        >
          <Plus className="h-4 w-4" />
          Add another photo
        </button>
      </div>

      {error && <p className={ui.error}>{error}</p>}
    </div>
  );
}
