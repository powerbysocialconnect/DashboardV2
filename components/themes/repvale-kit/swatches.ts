import { list, str, type KitSection } from "@/components/themes/shop-kit/shared";

/** Colour names the dots understand without any setting. */
const BUILT_IN: Record<string, string> = {
  black: "#111111", white: "#ffffff", grey: "#7d7b7f", gray: "#7d7b7f", charcoal: "#3d3d42", // pc-allow: garment colour for a product dot, not a theme colour
  navy: "#1d2440", ink: "#1d2440", slate: "#5d6b82", stone: "#7d7b86", chalk: "#e8e6e0", // pc-allow: garment colour for a product dot, not a theme colour
  cream: "#efe7d8", sage: "#9aa592", khaki: "#7a7452", olive: "#5f6137", green: "#3f6b4a", // pc-allow: garment colour for a product dot, not a theme colour
  blue: "#2f5da8", red: "#b3261e", pink: "#e3a5b1", burgundy: "#6b1f2e", brown: "#6b4a35", // pc-allow: garment colour for a product dot, not a theme colour
  beige: "#d9c8ae", sand: "#cdb894", lilac: "#b6a4cf", purple: "#5b3f8c", orange: "#d9661f", yellow: "#e8c53a", // pc-allow: garment colour for a product dot, not a theme colour
};

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** The dot colour for an option value name; "" when we do not know it. The product's own colour wins, then the owner's list. */
export function swatchColour(name: string, own: unknown, productSwatches?: unknown): string {
  const key = name.trim().toLowerCase();
  const set = Object.entries((productSwatches ?? {}) as Record<string, unknown>).find(([k]) => k.trim().toLowerCase() === key);
  if (set && HEX.test(str(set[1]).trim())) return str(set[1]).trim();
  const picked = list(own).find((row: KitSection) => str(row.name).trim().toLowerCase() === key);
  const value = picked ? str(picked.colour).trim() : "";
  return HEX.test(value) ? value : BUILT_IN[key] ?? "";
}
