import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/core/showcase";

/**
 * Demo brand and photos for the picker screenshot (`npm run theme:previews`).
 * Core has no photos of its own, so the product crops live in `public/themes/core/showcase/`.
 */
export const showcase: ThemeShowcase = {
  storeName: "Core Studio",
  products: [
    { name: "Wrap Dress", price: 88, image: `${IMG}/product-1.webp` },
    { name: "Overshirt", price: 92, compareAtPrice: 110, image: `${IMG}/product-2.webp` },
    { name: "Wide Trouser", price: 78, image: `${IMG}/product-3.webp` },
  ],
  sections: { featured_products: { columns: "3" } },
  categories: [
    { name: "Dresses", image: `${IMG}/product-1.webp` },
    { name: "Outerwear", image: `${IMG}/product-2.webp` },
    { name: "Trousers", image: `${IMG}/product-3.webp` },
  ],
};
