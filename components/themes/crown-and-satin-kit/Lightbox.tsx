"use client";

/** The enlarged photo, with arrows when there are several. */
import React, { useRef } from "react";
import { useDialogKeys } from "@/components/themes/shared/useDialogKeys";
import { str, type KitSection } from "@/components/themes/shop-kit/shared";
import { CloseIcon, Next, Prev } from "./icons";

interface Props {
  images: string[];
  at: number;
  name: string;
  /** The product page words: what the buttons say aloud. */
  words: KitSection;
  onClose: () => void;
  onStep?: (by: number) => void;
}

export default function Lightbox({ images, at, name, words, onClose, onStep }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  useDialogKeys(true, panel, onClose);
  const total = images.length;
  const photo = (i: number) => `${str(words.photoLabel)} ${((i + total) % total) + 1}`;
  return (
    <div className="cs-lightbox" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={name} tabIndex={-1}>
        <img src={images[at]} alt={name} />
        <button type="button" className="cs-icon cs-lightbox-close" aria-label={str(words.closeLabel)} onClick={onClose}><CloseIcon stroke={1.2} /></button>
        {total > 1 && onStep ? (
          <>
            <button type="button" className="cs-icon cs-lightbox-prev" aria-label={photo(at - 1)} onClick={() => onStep(-1)}><Prev /></button>
            <button type="button" className="cs-icon cs-lightbox-next" aria-label={photo(at + 1)} onClick={() => onStep(1)}><Next /></button>
          </>
        ) : null}
      </div>
    </div>
  );
}
