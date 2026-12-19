import { Images } from "lucide-react";
import type { PageSection } from "@/types/database";
import { cleanLook, cleanText, type PartLook } from "./look";
import type { PartDef } from "./types";

export const MAX_GALLERY_PHOTOS = 12;

export type GalleryLayout = "grid" | "slider";
export type GalleryColumns = 2 | 3 | 4;

export interface GalleryPhoto {
  id: string;
  url: string;
  alt: string;
  caption: string;
}

export interface GalleryPart {
  id: string;
  type: "gallery";
  heading: string;
  layout: GalleryLayout;
  columns: GalleryColumns;
  lightbox: boolean;
  photos: GalleryPhoto[];
  look?: PartLook;
}

export function isSafeGalleryImageUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return /^(\/(?![\/\\])|https:\/\/)/i.test(trimmed);
}

function cleanPhotoId(value: unknown, fallbackIndex: number): string {
  if (typeof value === "string") {
    const trimmed = value.trim().slice(0, 80);
    if (trimmed) return trimmed;
  }
  return `photo_${fallbackIndex + 1}`;
}

export function cleanGalleryPhoto(raw: unknown, index: number): GalleryPhoto {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawUrl = cleanText(obj.url, 2000);
  return {
    id: cleanPhotoId(obj.id, index),
    url: isSafeGalleryImageUrl(rawUrl) ? rawUrl : "",
    alt: cleanText(obj.alt, 200),
    caption: cleanText(obj.caption, 240),
  };
}

export function cleanGallery(raw: Record<string, unknown>): GalleryPart {
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 80) : "";
  const layout: GalleryLayout = raw.layout === "slider" ? "slider" : "grid";
  const rawCols = Number(raw.columns);
  const columns: GalleryColumns = rawCols === 2 || rawCols === 4 ? rawCols : 3;
  const lightbox = typeof raw.lightbox === "boolean" ? raw.lightbox : true;
  const rawPhotos = Array.isArray(raw.photos) ? raw.photos.slice(0, MAX_GALLERY_PHOTOS) : [];
  const photos = rawPhotos.map((item, idx) => cleanGalleryPhoto(item, idx));

  const out: GalleryPart = {
    id,
    type: "gallery",
    heading: cleanText(raw.heading, 160),
    layout,
    columns,
    lightbox,
    photos,
  };
  const look = cleanLook(raw.look);
  if (look) out.look = look;
  return out;
}

export function validateGallerySection(section: Record<string, unknown>): true | string {
  if (section.layout !== undefined && section.layout !== "grid" && section.layout !== "slider") {
    return "Gallery layout must be 'grid' or 'slider'";
  }
  if (section.columns !== undefined && ![2, 3, 4].includes(Number(section.columns))) {
    return "Gallery columns must be 2, 3, or 4";
  }
  if (section.lightbox !== undefined && typeof section.lightbox !== "boolean") {
    return "Gallery lightbox setting must be true or false";
  }
  if (!Array.isArray(section.photos)) {
    return "Gallery section requires a photos list";
  }
  if (section.photos.length > MAX_GALLERY_PHOTOS) {
    return `Gallery can have up to ${MAX_GALLERY_PHOTOS} photos`;
  }
  for (const item of section.photos) {
    if (!item || typeof item !== "object") {
      return "Each gallery photo must be an object";
    }
    const photo = item as Record<string, unknown>;
    if (typeof photo.url !== "string") {
      return "Each gallery photo must have a url string";
    }
    if (photo.url.trim() && !isSafeGalleryImageUrl(photo.url)) {
      return "A gallery photo address is not allowed";
    }
  }
  return true;
}

export const galleryPart: PartDef = {
  kind: "gallery",
  name: "Photo gallery",
  hint: "Show up to 12 photos in a grid or swipeable slider, with optional captions.",
  icon: Images,
  sectionType: "gallery",
  defaults(id) {
    return {
      id,
      type: "gallery",
      heading: "",
      layout: "grid",
      columns: 3,
      lightbox: true,
      photos: [{ id: "photo_1", url: "", alt: "", caption: "" }],
    } as unknown as PageSection;
  },
  clean(raw) {
    return cleanGallery(raw) as unknown as PageSection;
  },
};
