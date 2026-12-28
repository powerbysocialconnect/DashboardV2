import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/shop-base";
const SIZES = ["S", "M", "L", "XL"];

/** Size options, so the demo product page shows the size picker and size guide. */
function sized(price: number) {
  return {
    product_option_groups: [
      { id: "og-size", name: "Size", position: 0, product_option_values: SIZES.map((value) => ({ id: `ov-${value}`, value })) },
    ],
    product_variants: SIZES.map((value, i) => ({
      id: `var-${value}`,
      sku: `DEMO-${value}`,
      price,
      compare_at_price: null,
      stock: 5,
      active: true,
      is_default: i === 1,
      product_variant_options: [
        { option_value_id: `ov-${value}`, product_option_values: { id: `ov-${value}`, value, option_group_id: "og-size" } },
      ],
    })),
  };
}

const items: Array<[string, number]> = [
  ["Cotton crew top", 28],
  ["Relaxed trousers", 48],
  ["Canvas tote", 22],
  ["Ceramic mug", 16],
  ["Zip hoodie", 54],
  ["Everyday cap", 18],
  ["Linen cushion", 32],
  ["Water bottle", 20],
];

/** Demo data for `?showcase=1`: a menu with submenus and a product with sizes. */
export const showcase: ThemeShowcase = {
  storeName: "Your shop",
  products: items.map(([name, price], i) => ({
    name,
    price,
    image: `${IMG}/product-${i + 1}.svg`,
    gallery: [`${IMG}/product-${((i + 2) % 8) + 1}.svg`, `${IMG}/product-${((i + 4) % 8) + 1}.svg`],
    description: `${name}, crafted for everyday use with clean lines and durable materials.`,
    ...(i === 0 ? { extra: sized(price) } : {}),
  })),
  headerPages: [
    {
      title: "Shop",
      slug: "",
      href: "/collections/all",
      children: [
        {
          title: "Clothing",
          slug: "",
          href: "/collections/all",
          children: [
            { title: "Tops", slug: "", href: "/collections/all" },
            { title: "Trousers", slug: "", href: "/collections/all" },
          ],
        },
        { title: "Accessories", slug: "", href: "/collections/all" },
        { title: "Home", slug: "", href: "/collections/all" },
      ],
    },
    {
      title: "Collections",
      slug: "",
      href: "/collections/all",
      children: [
        { title: "New in", slug: "", href: "/collections/all" },
        { title: "Gifts", slug: "", href: "/collections/all" },
      ],
    },
    { title: "About", slug: "about" },
    { title: "Contact", slug: "contact" },
  ],
};
