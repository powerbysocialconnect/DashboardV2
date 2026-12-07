import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/morrowfen/showcase";

/** Demo brand and photos for the picker screenshot (`npm run theme:previews`). */
export const showcase: ThemeShowcase = {
  storeName: "Morrow Fen",
  products: [
    { name: "Alder Wrap Dress", price: 96, image: `${IMG}/card-1.webp` },
    { name: "Field Day Jacket", price: 42, image: `${IMG}/card-2.webp` },
    { name: "Willow Trousers", price: 36, image: `${IMG}/card-3.webp` },
    { name: "Alder Belt", price: 18, image: `${IMG}/card-4.webp` },
  ],
  categories: [
    { name: "Dresses", image: `${IMG}/card-1.webp` },
    { name: "Jackets", image: `${IMG}/card-2.webp` },
    { name: "Trousers", image: `${IMG}/card-3.webp` },
    { name: "Belts", image: `${IMG}/card-4.webp` },
  ],
};
