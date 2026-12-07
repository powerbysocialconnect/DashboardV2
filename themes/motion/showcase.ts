import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/motion";

/** Demo brand and photos for the picker screenshot (`npm run theme:previews`). */
export const showcase: ThemeShowcase = {
  storeName: "Form Hour",
  products: [
    { name: "Arc Contour Legging", price: 58, image: `${IMG}/product-1.webp` },
    { name: "Frame Rib Tank", price: 42, image: `${IMG}/card-1.webp` },
    { name: "Tempo Short", price: 36, image: `${IMG}/card-2.webp` },
  ],
  categories: [
    { name: "Leggings", image: `${IMG}/product-1.webp` },
    { name: "Tops", image: `${IMG}/card-1.webp` },
    { name: "Shorts", image: `${IMG}/card-2.webp` },
  ],
};
