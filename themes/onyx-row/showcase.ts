import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/onyx-row";
const hair = (name: string, price: number, file: string, detail: string, extra?: Record<string, unknown>) => ({
  name,
  price,
  image: `${IMG}/${file}.webp`,
  gallery: [`${IMG}/gallery-installed.webp`, `${IMG}/${detail}.webp`],
  ...(extra ? { extra } : {}),
});

/** Sample shop for Onyx Row (theme picker screenshot and fresh-store preview). */
export const showcase: ThemeShowcase = {
  storeName: "Onyx Row",
  products: [
    hair("Silk Straight 24-inch", 68, "silk-straight", "detail-weft"),
    hair("Body Wave Set", 124, "body-wave", "detail-finish"),
    hair("Deep Curl Set", 132, "deep-curl", "detail-weft", { stock: 0 }),
    hair("Straight Bundle Set", 118, "straight-set", "detail-finish"),
    { name: "Edge Styling Brush", price: 9, image: `${IMG}/edge-brush.webp` },
  ],
};
