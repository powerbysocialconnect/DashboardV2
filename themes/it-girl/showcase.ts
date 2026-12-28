import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/it-girl";

/** Demo brand and photos for It Girl (`npm run theme:previews` and fresh-store preview). */
export const showcase: ThemeShowcase = {
  storeName: "It Girl",
  products: [
    {
      name: "Rosie Satin Mini",
      price: 42,
      image: `${IMG}/commerce/rosie-front.jpg`,
    },
    {
      name: "Ivory Bow Slingbacks",
      price: 36,
      image: `${IMG}/products/ivory-bow-slingbacks.jpg`,
    },
    {
      name: "Petal Shoulder Bag",
      price: 29,
      image: `${IMG}/products/petal-shoulder-bag.jpg`,
    },
    {
      name: "Cherry Drape Midi",
      price: 52,
      image: `${IMG}/products/cherry-drape-midi.jpg`,
    },
    {
      name: "Berry Halter Mini",
      price: 45,
      image: `${IMG}/products/berry-halter-mini.jpg`,
    },
    {
      name: "Black Pointed Slingbacks",
      price: 39,
      image: `${IMG}/products/black-pointed-slingbacks.jpg`,
    },
    {
      name: "Pearl Top-Handle Bag",
      price: 34,
      image: `${IMG}/products/pearl-top-handle-bag.jpg`,
    },
    {
      name: "Lilac Satin Slip",
      price: 48,
      image: `${IMG}/products/lilac-satin-slip.jpg`,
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
