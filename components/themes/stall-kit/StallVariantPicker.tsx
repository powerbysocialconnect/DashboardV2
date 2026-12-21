"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import {
  pickStallChoice,
  stallCartLine,
  stallChoicePrompt,
  startStallChoice,
  viewStallChoice,
  type StallAcceptedOffer,
  type StallChoiceOption,
} from "@/lib/stalls/itemChoice";

/**
 * Colour, size and other choices of one item, for any stall theme:
 *
 *   const choice = useStallVariant(item, { acceptedOffer, onPhoto: showSlide });
 *   choice.view.pricePounds, .wasPounds, .from, .stockLabel, .sold, .photos   what to show now
 *   <StallVariantPicker options={choice.view.options} onPick={choice.pick} /> the buttons
 *   if (choice.prompt) setNotice(choice.prompt); else cart.add(choice.cartLine());
 *   <StallContactSheet item={choice.contactItem} onResume={choice.selectVariant} ... />
 *
 * `view.photos` changes with the colour when the seller gave each colour its own photos, so always build the
 * main photo and the thumbnails from it. `onPhoto` runs with the photo to show first. Items without options work the same way.
 */
export function useStallVariant(
  item: StallItemData,
  { acceptedOffer = null, onPhoto }: { acceptedOffer?: StallAcceptedOffer | null; onPhoto?: (index: number, instant: boolean) => void } = {}
) {
  const [selection, setSelection] = useState(() => startStallChoice(item, acceptedOffer?.variantId));
  const view = useMemo(() => viewStallChoice(item, selection, acceptedOffer), [item, selection, acceptedOffer]);
  const prompt = stallChoicePrompt(view);

  // The page opens on the first colour in stock, so its photo shows with its price.
  const startPhoto = useRef(view.photoIndex);
  const show = useRef(onPhoto);
  useEffect(() => {
    show.current = onPhoto;
  });
  useEffect(() => {
    if (startPhoto.current > 0) show.current?.(startPhoto.current, true);
  }, []);

  function select(next: ReturnType<typeof startStallChoice>) {
    setSelection(next);
    const { photoIndex, photos } = viewStallChoice(item, next, acceptedOffer);
    // Another colour with its own photos starts at its first one, without sliding past the old ones.
    const newPhotos = photos.join() !== view.photos.join();
    if (photoIndex >= 0 && (newPhotos || !item.photoSets)) onPhoto?.(photoIndex, newPhotos);
  }

  return {
    view,
    /** "Pick a size first.", or "" when everything is picked. */
    prompt,
    pick: (option: string, value: string) => select(pickStallChoice(item, selection, option, value)),
    /** Go to one exact variant, such as the one a saved message was about. */
    selectVariant: (variantId: string | null | undefined) => {
      if (variantId && item.variants?.some((v) => v.id === variantId)) select(startStallChoice(item, variantId));
    },
    cartLine: () => stallCartLine(item, selection, view),
    /** For the message and offer sheet: an offer is always on one exact variant. */
    contactItem: {
      ...item,
      title: view.label ? `${item.title} (${view.label})` : item.title,
      photos: view.photoIndex >= 0 ? [view.photos[view.photoIndex]] : item.photos,
      pricePounds: view.pricePounds,
      stock: view.stock,
      acceptOffers: item.acceptOffers && !view.offer && (!item.variants?.length || view.variantId !== null),
      variantId: view.variantId,
    },
  };
}

type PickerProps = { options: StallChoiceOption[]; onPick: (option: string, value: string) => void };

/** One row of buttons per option. A value that is sold out says so and cannot be picked. */
export function StallVariantPicker({ options, onPick }: PickerProps) {
  if (options.length === 0) return null;
  return (
    <div className="pc-stall-options">
      {options.map((option) => (
        <div key={option.name} role="group" aria-label={option.name}>
          <p className="pc-stall-option-label">{option.name}</p>
          <div className="pc-stall-option-row">
            {option.values.map(({ value, picked, soldOut }) => (
              <button
                key={value}
                type="button"
                className="pc-stall-option"
                aria-pressed={picked}
                disabled={soldOut}
                onClick={() => onPick(option.name, value)}
              >
                <span>{value}</span>
                {soldOut ? <small>Sold out</small> : null}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The same choices as drop-downs, for looks that keep the page quiet. */
export function StallVariantSelects({ options, onPick }: PickerProps) {
  if (options.length === 0) return null;
  return (
    <div className="pc-stall-options">
      {options.map((option) => (
        <label key={option.name}>
          <span className="pc-stall-option-label">{option.name}</span>
          <select value={option.values.find((v) => v.picked)?.value ?? ""} onChange={(e) => onPick(option.name, e.target.value)}>
            {option.values.length > 1 ? (
              <option value="" disabled>
                Choose
              </option>
            ) : null}
            {option.values.map(({ value, soldOut }) => (
              <option key={value} value={value} disabled={soldOut}>
                {soldOut ? `${value} (sold out)` : value}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
