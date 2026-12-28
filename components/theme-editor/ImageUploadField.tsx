"use client";

import { useSiteWords } from "@/components/dashboard/SiteModeContext";
import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertCircle,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  downscaleImageToWebP,
  inferImagePreset,
  maxWidthForPreset,
  validateClientImageFile,
  type ImageUploadPreset,
} from "./imageResize";
import {
  checkStallImageDimensions,
  resolveStallImageSpec,
  type StallBannerFocus,
  type StallImageSpec,
  type StallImageWarning,
} from "@/lib/stalls/imageSpecs";
import {
  StallImageSizeGuide,
  StallImageWarnings,
  useStallImageGuide,
} from "./StallImageSizeGuide";
import { useStallSay } from "@/components/stalls/useActiveStall";

/** Reads natural pixel dimensions of a local File without uploading it. */
function readFileDimensions(file: File): Promise<{ width: number; height: number } | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

export interface ImageUploadFieldProps {
  value: string;
  onChange: (url: string) => void;
  uploadEndpoint?: string;
  fieldKey: string;
  sectionId?: string;
  label?: string;
  preset?: ImageUploadPreset;
  placeholder?: string;
  disabled?: boolean;
  /** Compact layout for repeater items */
  compact?: boolean;
  /** True when the value is the theme's built-in sample picture, not an upload */
  isSample?: boolean;
  /** Optional explicit stall image size spec (auto-resolved inside StallImageGuideProvider). */
  sizeSpec?: StallImageSpec;
  /** Current banner focus on phones ("left" | "center" | "right"). */
  bannerFocus?: StallBannerFocus;
}

export function ImageUploadField({
  value,
  onChange,
  uploadEndpoint,
  fieldKey,
  sectionId = "theme",
  label = "Image",
  preset,
  placeholder = "https://… or /uploads/…",
  disabled = false,
  compact = false,
  isSample = false,
  sizeSpec,
  bannerFocus,
}: ImageUploadFieldProps) {
  const say = useStallSay();
  const w = useSiteWords();
  const stallGuide = useStallImageGuide();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingName, setUploadingName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<StallImageWarning[]>([]);
  const [imgError, setImgError] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);

  const effectivePreset = preset ?? inferImagePreset(fieldKey, sectionId);
  const effectiveSpec =
    sizeSpec ??
    (stallGuide?.enabled
      ? resolveStallImageSpec(fieldKey, sectionId, stallGuide.themeCode)
      : null);
  const effectiveBannerFocus = bannerFocus ?? stallGuide?.bannerFocus ?? "center";
  const hasValue = Boolean(value && value.trim().length > 0);

  useEffect(() => {
    setImgError(false);
    setWarnings([]);
  }, [value]);

  async function handleFile(rawFile: File) {
    setError(null);
    const validationErr = validateClientImageFile(rawFile);
    if (validationErr) {
      setError(validationErr);
      toast.error(validationErr, { position: "bottom-right" });
      return;
    }

    if (!uploadEndpoint) {
      setError("Upload endpoint is not configured.");
      return;
    }

    setUploading(true);
    setUploadingName(rawFile.name);
    try {
      let fileWarnings: StallImageWarning[] = [];
      if (effectiveSpec) {
        const dims = await readFileDimensions(rawFile);
        if (dims) {
          fileWarnings = checkStallImageDimensions(dims.width, dims.height, effectiveSpec);
        }
      }

      const maxWidth = maxWidthForPreset(effectivePreset);
      const processed = await downscaleImageToWebP(rawFile, maxWidth);

      const formData = new FormData();
      formData.append("file", processed);
      formData.append("sectionId", sectionId);
      formData.append("fieldKey", fieldKey);
      formData.append("preset", effectivePreset);

      const res = await fetch(uploadEndpoint, {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error || "Failed to upload image.";
        setError(msg);
        toast.error(msg, { position: "bottom-right" });
        return;
      }

      if (typeof data.url === "string" && data.url) {
        setImgError(false);
        onChange(data.url);
        setWarnings(fileWarnings);
        setShowLinkInput(false);
        toast.success(
          stallGuide?.enabled
            ? say("Picture added. Click Publish changes to put it on your stall.")
            : `Picture added. Click Publish changes to put it on your ${w.site}.`,
          {
            position: "bottom-right",
          }
        );
      } else {
        setError("Upload succeeded but no image URL was returned.");
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Network error while uploading image.";
      setError(msg);
      toast.error(msg, { position: "bottom-right" });
    } finally {
      setUploading(false);
      setUploadingName(null);
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void handleFile(file);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (disabled || uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void handleFile(file);
  }

  function openPicker() {
    if (disabled || uploading) return;
    inputRef.current?.click();
  }

  const maxWidthHint =
    effectivePreset === "logo"
      ? "PNG, JPEG, or WebP · auto-resized to 1000px · up to 25 MB"
      : effectivePreset === "mobile"
      ? "PNG, JPEG, or WebP · auto-resized to 1080px · up to 25 MB"
      : "PNG, JPEG, or WebP · auto-resized to 1920px · up to 25 MB";

  return (
    <div
      className="space-y-2"
      data-testid={`image-upload-${sectionId}-${fieldKey}`}
      data-upload-state={uploading ? "uploading" : hasValue ? "done" : "empty"}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleInputChange}
        disabled={disabled || uploading}
        aria-label={`Upload ${label}`}
      />

      {uploading ? (
        <div
          className={`flex items-center justify-center gap-2.5 rounded-lg border border-dashed border-primary/50 bg-primary/5 text-xs text-muted-foreground ${
            compact ? "px-3 py-4" : "px-4 py-6"
          }`}
        >
          <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
          <span className="truncate font-medium text-foreground">
            Uploading {uploadingName || "image"}…
          </span>
        </div>
      ) : hasValue ? (
        <div className="rounded-lg border bg-card overflow-hidden">
          <div
            className={`relative flex items-center justify-center bg-muted/40 ${
              effectivePreset === "logo"
                ? "p-4 min-h-[84px]"
                : compact
                ? "h-28"
                : "h-36"
            }`}
          >
            {imgError ? (
              <div className="flex flex-col items-center gap-1 text-center px-3 py-2 text-muted-foreground">
                <AlertCircle className="h-4 w-4 text-amber-600" />
                <span className="text-[11px]">Preview could not load. Replace or check the link.</span>
              </div>
            ) : (
              <img
                src={value}
                alt={label}
                onError={() => setImgError(true)}
                onLoad={(e) => {
                  if (!effectiveSpec) return;
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setWarnings(
                      checkStallImageDimensions(img.naturalWidth, img.naturalHeight, effectiveSpec)
                    );
                  }
                }}
                className={
                  effectivePreset === "logo"
                    ? "max-h-14 max-w-[220px] object-contain"
                    : "h-full w-full object-cover"
                }
              />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-3 py-2">
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground truncate max-w-[60%]">
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {isSample ? "Sample picture" : value.split("/").pop() || "Uploaded image"}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={openPicker}
                disabled={disabled}
              >
                <RefreshCw className="mr-1.5 h-3 w-3" />
                Replace
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                onClick={() => {
                  setError(null);
                  onChange("");
                }}
                disabled={disabled}
              >
                <Trash2 className="mr-1 h-3 w-3" />
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed text-center transition-colors cursor-pointer ${
            compact ? "px-3 py-4" : "px-4 py-6"
          } ${
            dragging
              ? "border-primary bg-primary/5"
              : "border-border bg-muted/20 hover:border-primary/60 hover:bg-muted/40"
          } ${disabled ? "opacity-50 pointer-events-none" : ""}`}
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-background border shadow-sm">
            <Upload className="h-4 w-4 text-muted-foreground" />
          </div>
          <p className="text-xs font-medium text-foreground">
            Click to upload or drag &amp; drop
          </p>
          <p className="text-[11px] text-muted-foreground">{maxWidthHint}</p>
        </div>
      )}

      {effectiveSpec && (
        <StallImageSizeGuide
          spec={effectiveSpec}
          bannerFocus={effectiveBannerFocus}
          compact={compact}
        />
      )}

      {warnings.length > 0 && <StallImageWarnings warnings={warnings} />}

      {error && (
        <div className="flex items-start gap-1.5 rounded-md border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Small secondary option for pasting an external/relative URL */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => setShowLinkInput((prev) => !prev)}
          className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
        >
          <Link2 className="h-3 w-3" />
          {showLinkInput ? "Hide image link" : "Or paste an image link"}
        </button>
        {showLinkInput && (
          <Input
            type="url"
            value={value}
            onChange={(e) => {
              setError(null);
              onChange(e.target.value);
            }}
            placeholder={placeholder}
            disabled={disabled}
            className="h-8 text-xs font-mono"
          />
        )}
      </div>
    </div>
  );
}
