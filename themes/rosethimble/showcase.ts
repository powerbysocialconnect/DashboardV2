import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/rosethimble";

/** Demo brand and photos for the picker screenshot (`npm run theme:previews`). */
export const showcase: ThemeShowcase = {
  storeName: "Rosethimble",
  products: [
    { name: "Petal Milk Serum", price: 28, compareAtPrice: 35, image: `${IMG}/serum.jpg` },
    { name: "Dawn Cream", price: 42, image: `${IMG}/cream.jpg` },
    { name: "Rinse Balm", price: 36, image: `${IMG}/balm.jpg` },
    { name: "Petal Milk Duo", price: 50, image: `${IMG}/duo.jpg` },
  ],
  categories: [
    { name: "Serums", image: `${IMG}/serum.jpg` },
    { name: "Creams", image: `${IMG}/cream.jpg` },
    { name: "Balms", image: `${IMG}/balm.jpg` },
    { name: "Duos", image: `${IMG}/duo.jpg` },
  ],
};
