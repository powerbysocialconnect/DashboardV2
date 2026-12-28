/**
 * Some demo sellers have a lettered mark ("JC", "R") or a photo of a person. A real stall shows its own
 * initials in the same frame, so buyers never see the demo seller. Picture marks (a kiln, a cat) have no
 * entry here.
 */
const DEMO_MARKS: Record<string, { letters: 1 | 2; svg: (text: string) => string }> = {
  "/themes/bubblegum-pop/surfaces/seller-monogram.svg": {
    letters: 2,
    svg: (t) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><circle cx="64" cy="64" r="62" fill="#FCEF9A"/><text x="64" y="78" font-family="Rockwell Extra Bold, Georgia, sans-serif" font-size="40" fill="#28152B" font-weight="800" text-anchor="middle">${t}</text></svg>`,
  },
  "/themes/velvet-blush/surfaces/rose-and-ribbon-mark.svg": {
    letters: 1,
    svg: (t) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="22" fill="#763249"/><text x="22" y="28.6" font-family="Georgia, sans-serif" font-size="20.68" fill="#FFFFFF" font-weight="400" text-anchor="middle" font-style="italic">${t}</text></svg>`,
  },
  "/themes/rose-reverie/seller/maia-initial.svg": {
    letters: 1,
    svg: (t) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><circle cx="36" cy="36" r="35" fill="#F4DFE0"/><text x="36" y="48" font-family="Baskerville Old Face, Georgia, sans-serif" font-size="39" fill="#602F42" font-weight="400" text-anchor="middle">${t}</text></svg>`,
  },
  "/themes/noir-editorial/seller/vesper-assembly-mark.svg": {
    letters: 2,
    // Tall narrow letters that fill the box, as the demo's drawn mark does. Thin letters keep their own width.
    svg: (t) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="31" height="30" viewBox="0 0 31 30"><text x="15.5" y="23.5" font-family="Baskerville Old Face, Baskerville, Georgia, serif" font-size="26" fill="#151518" font-weight="400" text-anchor="middle"${/^[^IJ1]{2}$/u.test(t) ? ` textLength="28" lengthAdjust="spacingAndGlyphs"` : ""}>${t}</text></svg>`,
  },
  // These two demos show a person's photo. The mark is a full square like the photo, so the theme's round frame crops it.
  "/themes/replay-rack/profile.jpg": {
    letters: 2,
    svg: (t) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="414" height="414" viewBox="0 0 414 414"><rect width="414" height="414" fill="#183BD7"/><text x="207" y="260" font-family="Archivo Black, Arial Black, Arial, sans-serif" font-size="148" fill="#FFFFFF" font-weight="900" text-anchor="middle">${t}</text></svg>`,
  },
  "/themes/static-fm/profile.jpg": {
    letters: 2,
    svg: (t) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="414" height="414" viewBox="0 0 414 414"><rect width="414" height="414" fill="#52262A"/><text x="207" y="264" font-family="Georgia, serif" font-size="164" fill="#FFB49B" font-weight="700" font-style="italic" text-anchor="middle">${t}</text></svg>`,
  },
};

/** The first letters of a stall's name, "The Oak Lane" giving "OL". Empty when the name has none. */
export function stallInitials(name: string, letters: 1 | 2 = 2): string {
  const all = name.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu) ?? [];
  const main = all.filter((word) => !/^(the|and|of)$/i.test(word));
  return (main.length ? main : all)
    .slice(0, letters)
    .map((word) => Array.from(word)[0].toUpperCase())
    .join("");
}

/** The mark a stall shows while its owner has not added a photo or logo. */
export function untouchedStallMark(opts: { sampleAvatar: string; name: string; isSample: boolean }): string {
  const mark = DEMO_MARKS[opts.sampleAvatar];
  if (opts.isSample || !mark) return opts.sampleAvatar;
  const text = stallInitials(opts.name, mark.letters);
  return text ? `data:image/svg+xml,${encodeURIComponent(mark.svg(text))}` : "";
}
