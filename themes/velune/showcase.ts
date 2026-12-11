import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/velune";

/** Demo brand and photos for the picker screenshot (`npm run theme:previews`). */
export const showcase: ThemeShowcase = {
  storeName: "Velune Strand",
  products: [
    { name: "Deep Wave Bundle", price: 84, image: `${IMG}/product-1.webp` },
    { name: "Glass Straight Duo", price: 42, image: `${IMG}/card-1.webp` },
    { name: "Soft Wave Edit", price: 36, image: `${IMG}/card-2.webp` },
  ],
  categories: [
    { name: "Bundles", image: `${IMG}/product-1.webp` },
    { name: "Straight", image: `${IMG}/card-1.webp` },
    { name: "Wave", image: `${IMG}/card-2.webp` },
  ],
  sections: {
    announcement_bar: {
      enabled: true,
      text: "Free delivery on qualifying orders",
    },
    hero: {
      eyebrow: "The Texture Edit",
      heading: "Hair with presence.",
      subheading: "A glossy S-wave with movement from root to tip.",
    },
    service_features: {
      enabled: true,
      items: [
        { title: "UK delivery", subtitle: "" },
        { title: "Easy returns", subtitle: "" },
        { title: "Shop the collection", subtitle: "" },
      ],
    },
    brand_statement: {
      enabled: true,
      heading: "Texture, your way",
      body: "Human hair bundles and edits chosen for movement, shine and wear.",
    },
  },
};
