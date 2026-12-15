"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import { cleanGallery, type GalleryPart, type GalleryPhoto } from "@/lib/pages/parts/gallery";
import type { PageSection } from "@/types/database";

const GRID_COLUMNS_CLASS: Record<2 | 3 | 4, string> = {
  2: "grid-cols-2 md:grid-cols-2",
  3: "grid-cols-2 md:grid-cols-3",
  4: "grid-cols-2 md:grid-cols-4",
};

function PhotoCard({
  photo,
  lightbox,
  onOpen,
  className = "",
}: {
  photo: GalleryPhoto;
  lightbox: boolean;
  onOpen: () => void;
  className?: string;
}) {
  return (
    <figure className={`min-w-0 ${className}`}>
      {lightbox ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={photo.caption ? `Enlarge photo: ${photo.caption}` : photo.alt ? `Enlarge photo: ${photo.alt}` : "Enlarge photo"}
          className="group relative block w-full overflow-hidden rounded-[var(--pc-radius,12px)] bg-[var(--pc-surface,#F5F3F1)] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pc-text,#141312)]"
        >
          <div className="aspect-[4/3] w-full overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo.url}
              alt={photo.alt || photo.caption || ""}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </div>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 bottom-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            <ZoomIn className="h-4 w-4" />
          </span>
        </button>
      ) : (
        <div className="aspect-[4/3] w-full overflow-hidden rounded-[var(--pc-radius,12px)] bg-[var(--pc-surface,#F5F3F1)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt={photo.alt || photo.caption || ""} className="h-full w-full object-cover" />
        </div>
      )}
      {photo.caption && (
        <figcaption className="mt-2 text-sm leading-snug text-[var(--pc-muted,#6B625D)]">
          {photo.caption}
        </figcaption>
      )}
    </figure>
  );
}

export function GalleryBlock({
  section,
  showEmptyPlaceholder = false,
}: {
  section: GalleryPart | PageSection | Record<string, unknown>;
  showEmptyPlaceholder?: boolean;
}) {
  const gallery = cleanGallery(section as unknown as Record<string, unknown>);
  const photos = gallery.photos.filter((p) => Boolean(p.url));
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveIndex(null);
      if (e.key === "ArrowRight") setActiveIndex((i) => (i === null ? null : (i + 1) % photos.length));
      if (e.key === "ArrowLeft") setActiveIndex((i) => (i === null ? null : (i - 1 + photos.length) % photos.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, photos.length]);

  if (photos.length === 0) {
    if (!showEmptyPlaceholder) return null;
    return (
      <div className="rounded-xl border border-dashed border-[#E5E0DA] bg-[#FAFAFA] px-6 py-10 text-center text-sm text-[#6B625D]">
        Add photos to see your gallery here.
      </div>
    );
  }

  const scrollToSlide = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(photos.length - 1, nextIdx));
    setSlideIndex(clamped);
    const track = trackRef.current;
    if (!track) return;
    const child = track.children[clamped] as HTMLElement | undefined;
    if (child) {
      track.scrollTo({ left: child.offsetLeft, behavior: "smooth" });
    }
  };

  const activePhoto = activeIndex !== null ? photos[activeIndex] : null;

  return (
    <section className="mx-auto w-full max-w-[1400px] overflow-hidden px-4 py-10 sm:px-6 md:py-16">
      {gallery.heading && (
        <h2 className="pc-heading mb-6 text-2xl font-bold tracking-tight text-[var(--pc-text,#141312)] md:mb-8 md:text-3xl">
          {gallery.heading}
        </h2>
      )}

      {gallery.layout === "slider" ? (
        <div className="relative">
          <div
            ref={trackRef}
            onScroll={() => {
              const track = trackRef.current;
              if (!track || track.children.length === 0) return;
              const first = track.children[0] as HTMLElement;
              const step = first.offsetWidth + 16;
              if (step > 0) {
                setSlideIndex(Math.min(photos.length - 1, Math.round(track.scrollLeft / step)));
              }
            }}
            className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {photos.map((photo, index) => (
              <div
                key={photo.id}
                className={
                  photos.length === 1
                    ? "w-full shrink-0 snap-start"
                    : "w-[82%] shrink-0 snap-start sm:w-[48%] lg:w-[32%]"
                }
              >
                <PhotoCard
                  photo={photo}
                  lightbox={gallery.lightbox}
                  onOpen={() => setActiveIndex(index)}
                />
              </div>
            ))}
          </div>

          {photos.length > 1 && (
            <div className="mt-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-1.5" aria-label="Slide position">
                {photos.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    aria-label={`Go to photo ${idx + 1}`}
                    onClick={() => scrollToSlide(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === slideIndex
                        ? "w-6 bg-[var(--pc-text,#141312)]"
                        : "w-2 bg-[var(--pc-border,#D6D0C8)]"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous photo"
                  disabled={slideIndex <= 0}
                  onClick={() => scrollToSlide(slideIndex - 1)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--pc-border,#E5E0DA)] bg-[var(--pc-bg,#FFFFFF)] text-[var(--pc-text,#141312)] disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  disabled={slideIndex >= photos.length - 1}
                  onClick={() => scrollToSlide(slideIndex + 1)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--pc-border,#E5E0DA)] bg-[var(--pc-bg,#FFFFFF)] text-[var(--pc-text,#141312)] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className={`grid gap-4 sm:gap-5 ${GRID_COLUMNS_CLASS[gallery.columns]}`}>
          {photos.map((photo, index) => (
            <PhotoCard
              key={photo.id}
              photo={photo}
              lightbox={gallery.lightbox}
              onOpen={() => setActiveIndex(index)}
            />
          ))}
        </div>
      )}

      {activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged photo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="relative flex max-h-[92vh] max-w-[92vw] flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close photo"
              onClick={() => setActiveIndex(null)}
              className="absolute -top-11 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activePhoto.url}
              alt={activePhoto.alt || activePhoto.caption || ""}
              className="max-h-[78vh] max-w-[90vw] rounded-lg object-contain"
            />

            <div className="mt-3 flex w-full items-center justify-between gap-4 text-sm text-white/90">
              <p className="min-w-0 flex-1 truncate">{activePhoto.caption || activePhoto.alt || ""}</p>
              {photos.length > 1 && (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous enlarged photo"
                    onClick={() => setActiveIndex((i) => (i === null ? 0 : (i - 1 + photos.length) % photos.length))}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="tabular-nums text-xs text-white/75">
                    {(activeIndex ?? 0) + 1} / {photos.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next enlarged photo"
                    onClick={() => setActiveIndex((i) => (i === null ? 0 : (i + 1) % photos.length))}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
