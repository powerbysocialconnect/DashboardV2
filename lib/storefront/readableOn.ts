/**
 * Picks the more readable of two text colours for a background, by WCAG contrast. Plain
 * TypeScript so the choice can be tested; the panels pass colours read from the theme at runtime.
 */

export type Rgb = [number, number, number];

/** "#abc", "#aabbcc", "rgb(1, 2, 3)" or "rgba(1 2 3 / 50%)" to [r, g, b]; null when it is something else. */
export function parseColor(input: string | null | undefined): Rgb | null {
  const text = String(input ?? "").trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(text);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16)) as Rgb;
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(text);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)) as Rgb;
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(text);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

function luminance([r, g, b]: Rgb): number {
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** 0 or 1: the index of the candidate with the higher contrast on `background`; null when a colour cannot be read. */
export function pickReadable(background: string, candidates: [string, string]): 0 | 1 | null {
  const bg = parseColor(background);
  const a = parseColor(candidates[0]);
  const b = parseColor(candidates[1]);
  if (!bg || !a || !b) return null;
  return contrastRatio(a, bg) >= contrastRatio(b, bg) ? 0 : 1;
}
