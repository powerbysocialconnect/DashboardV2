/** Small hex colour maths for stall looks. Plain functions, no theme values in here. */

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isHex(value: unknown): value is string {
  return typeof value === "string" && HEX.test(value.trim());
}

/** "#abc" to "#AABBCC". Anything that is not a hex colour comes back as "#000000". */
export function normalHex(value: unknown): string {
  if (!isHex(value)) return "#000000";
  const raw = value.trim().slice(1);
  const full = raw.length === 3 ? raw.replace(/./g, "$&$&") : raw;
  return `#${full.toUpperCase()}`;
}

function channels(hex: string): [number, number, number] {
  const h = normalHex(hex);
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

export function mixHex(a: string, b: string, amountOfB: number): string {
  const ca = channels(a);
  const cb = channels(b);
  return `#${ca
    .map((v, i) => Math.round(v + (cb[i] - v) * amountOfB).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The better readable of two inks on a colour, else plain black or white. */
export function onColour(bg: string, inkA: string, inkB: string): string {
  const best = contrast(inkA, bg) >= contrast(inkB, bg) ? inkA : inkB;
  if (contrast(best, bg) >= 4.5) return normalHex(best);
  return contrast("#FFFFFF", bg) >= contrast("#000000", bg) ? "#FFFFFF" : "#000000";
}
