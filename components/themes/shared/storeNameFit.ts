import type { CSSProperties } from "react";

/**
 * A store name that is one long word ("Lafamousboutique") must never break in the middle.
 * It stays on one line and shrinks to the room the header has. Names with spaces, and
 * short words, keep the theme's normal size and wrapping.
 *
 * Put `STORE_NAME_FIT_BOX` on the box around the name and spread `style`/`className` on the
 * name itself. The sizing rule is `.pc-name-fit` in app/globals.css.
 */
export const STORE_NAME_FIT_BOX = "max-md:[container-type:inline-size]";

const MIN_LENGTH = 10;

export interface StoreNameFitOptions {
  /** The theme's normal name size on phones and on larger screens. */
  phone: string;
  desktop: string;
  /** Average letter width in em, including letter spacing, with a little spare: [phone, desktop]. */
  letter: [number, number];
}

export function storeNameFit(
  name: string,
  { phone, desktop, letter }: StoreNameFitOptions
): { className: string; style: CSSProperties } | null {
  const word = name.trim();
  if (word.length < MIN_LENGTH || /\s/.test(word)) return null;
  return {
    className: "pc-name-fit",
    style: {
      "--pc-name-phone": phone,
      "--pc-name-desktop": desktop,
      "--pc-name-width-phone": String(Number((word.length * letter[0]).toFixed(2))),
      "--pc-name-width-desktop": String(Number((word.length * letter[1]).toFixed(2))),
    } as CSSProperties,
  };
}
