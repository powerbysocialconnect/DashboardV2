import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/glowing";

/** Demo brand and photos for the picker screenshot (`npm run theme:previews`). */
export const showcase: ThemeShowcase = {
  storeName: "Aurelle",
  products: [
    { name: "Amber Glow Serum", price: 48, compareAtPrice: 60, image: `${IMG}/product-1.jpg` },
    { name: "Cloud Cream", price: 52, image: `${IMG}/product-2.jpg` },
    { name: "Silk Cleansing Oil", price: 38, image: `${IMG}/product-3.jpg` },
    { name: "The Ritual Set", price: 110, compareAtPrice: 130, image: `${IMG}/product-4.jpg` },
  ],
  categories: [
    { name: "Serums", image: `${IMG}/product-1.jpg` },
    { name: "Creams", image: `${IMG}/product-2.jpg` },
    { name: "Cleansers", image: `${IMG}/product-3.jpg` },
    { name: "Sets", image: `${IMG}/product-4.jpg` },
  ],
};
