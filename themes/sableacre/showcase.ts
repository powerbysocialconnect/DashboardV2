import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/sableacre";

/** Demo brand and photos for the picker screenshot (`npm run theme:previews`). */
export const showcase: ThemeShowcase = {
  storeName: "Sable Acre",
  products: [
    { name: "Dune Barrier Cream", price: 64, image: `${IMG}/card-1.webp` },
    { name: "Veil Face Oil", price: 42, image: `${IMG}/card-2.webp` },
    { name: "Stillwater Cleanser", price: 36, image: `${IMG}/card-3.webp` },
    { name: "Dune Ritual Pair", price: 104, image: `${IMG}/card-4.webp` },
  ],
  categories: [
    { name: "Creams", image: `${IMG}/category-1.webp` },
    { name: "Oils", image: `${IMG}/category-2.webp` },
    { name: "Cleansers", image: `${IMG}/category-3.webp` },
    { name: "Pairs", image: `${IMG}/category-4.webp` },
  ],
  sections: {
    announcement_bar: {
      enabled: true,
      text: "New seasonal edit available now",
      marqueeSecondText: "Explore the collection",
    },
    service_features: {
      enabled: true,
      items: [
        { title: "THE COLLECTION", subtitle: "" },
        { title: "CURATED EDIT", subtitle: "" },
        { title: "SHOP THE COLLECTION", subtitle: "" },
      ],
    },
    social_gallery: {
      enabled: true,
      image1: `${IMG}/hero.webp`,
      image2: `${IMG}/card-1.webp`,
      image3: `${IMG}/card-2.webp`,
      image4: `${IMG}/category-4.webp`,
      image5: `${IMG}/card-4.webp`,
      image6: `${IMG}/card-3.webp`,
    },
    promotional_banner: {
      heading: "The Dune ritual",
      subheading: "Massage Dune Barrier Cream onto freshly cleansed skin.",
      ctaLabel: "Shop Dune →",
    },
    footer: {
      brandDescription: "Collection updates\nUnited Kingdom · GBP",
    },
  },
};
