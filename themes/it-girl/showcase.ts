import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/it-girl";

/** The tabs on every sample product. A new store gets the same words, editable on each product. */
const TABS = {
  description: "Designed for an effortless evening silhouette.",
  extra: {
    custom_content: {
      tabs: {
        materials: "Check garment label for exact fabric composition and fit notes.",
        size_fit: "Follow garment care label instructions.",
        shipping_returns: "Delivery options and pricing are confirmed in your bag before checkout.",
      },
    },
  },
};

/** Demo brand and photos for It Girl (`npm run theme:previews` and fresh-store preview). */
export const showcase: ThemeShowcase = {
  storeName: "It Girl",
  products: [
    {
      name: "Rosie Satin Mini",
      price: 42,
      image: `${IMG}/commerce/rosie-front.jpg`,
      ...TABS,
    },
    {
      name: "Ivory Bow Slingbacks",
      price: 36,
      image: `${IMG}/products/ivory-bow-slingbacks.jpg`,
      ...TABS,
    },
    {
      name: "Petal Shoulder Bag",
      price: 29,
      image: `${IMG}/products/petal-shoulder-bag.jpg`,
      ...TABS,
    },
    {
      name: "Cherry Drape Midi",
      price: 52,
      image: `${IMG}/products/cherry-drape-midi.jpg`,
      ...TABS,
    },
    {
      name: "Berry Halter Mini",
      price: 45,
      image: `${IMG}/products/berry-halter-mini.jpg`,
      ...TABS,
    },
    {
      name: "Black Pointed Slingbacks",
      price: 39,
      image: `${IMG}/products/black-pointed-slingbacks.jpg`,
      ...TABS,
    },
    {
      name: "Pearl Top-Handle Bag",
      price: 34,
      image: `${IMG}/products/pearl-top-handle-bag.jpg`,
      ...TABS,
    },
    {
      name: "Lilac Satin Slip",
      price: 48,
      image: `${IMG}/products/lilac-satin-slip.jpg`,
      ...TABS,
    },
  ],
  categories: [
    { name: "Dresses", image: `${IMG}/categories/dresses.jpg` },
    { name: "Heels", image: `${IMG}/categories/heels.jpg` },
    { name: "Bags", image: `${IMG}/categories/bags.jpg` },
    { name: "Occasionwear", image: `${IMG}/categories/occasionwear.jpg` },
  ],
  headerPages: [
    { title: "Home", slug: "", href: "/" },
    { title: "Shop all", slug: "", href: "/collections/all" },
    {
      title: "Collections",
      slug: "",
      href: "/collections/all",
      children: [
        { title: "Dresses", slug: "", href: "/collections/dresses" },
        { title: "Heels", slug: "", href: "/collections/heels" },
        { title: "Bags", slug: "", href: "/collections/bags" },
        { title: "Occasionwear", slug: "", href: "/collections/occasionwear" },
      ],
    },
    { title: "Contact", slug: "", href: "#footer" },
  ],
};
