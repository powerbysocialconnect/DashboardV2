import type { ThemeShowcase } from "@/lib/themes/showcase";

/** The demo store: the four products, menu and footer of the approved design. */
const IMG = "/themes/dewe-skin";

type Item = { id: string; name: string; price: number };

// In the order of the home page row.
const items: Item[] = [
  { id: "serum", name: "Glass Skin Glow Serum", price: 38 },
  { id: "water-cream", name: "Hydrating Water Cream", price: 42 },
  { id: "rice-cleanser", name: "Gentle Rice Cleanser", price: 28 },
  { id: "vitamin-c", name: "Vitamin C Brightening Essence", price: 35 },
];

/** "Complete your routine" shows these, in the design's order. */
const ROUTINE = ["rice-cleanser", "vitamin-c", "water-cream", "serum"];
const demoId = (id: string) => `showcase-prod-${items.findIndex((i) => i.id === id) + 1}`;

export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "DEWÉ SKIN",
  products: items.map((item) => {
    const serum = item.id === "serum";
    return {
      name: item.name,
      price: item.price,
      image: serum ? `${IMG}/product/gallery/serum-hero.jpg` : `${IMG}/product/routine/${item.id}.jpg`,
      gallery: serum ? [`${IMG}/product/gallery/serum-flatlay.jpg`, `${IMG}/product/gallery/serum-drop.jpg`] : [],
      description: serum ? "A silky serum that slips into your daily routine and leaves a fresh, dewy finish. Layer it under water cream." : "",
      extra: {
        card_image: `${IMG}/bestsellers/${item.id}.jpg`,
        range_image: `${IMG}/product/routine/${item.id}.jpg`,
        pairs_image: `${IMG}/cart/pairs/${item.id}.jpg`,
        bag_image: serum ? `${IMG}/cart/items/serum.jpg` : `${IMG}/cart/pairs/${item.id}.jpg`,
        ...(serum
          ? {
              product_option_groups: [{ id: "og-serum-size", name: "Size", position: 0, product_option_values: [{ id: "ov-serum-30", value: "30 mL" }] }],
              product_variants: [
                {
                  id: "var-serum-30",
                  sku: "DEMO-serum-30",
                  price: item.price,
                  compare_at_price: null,
                  stock: 10,
                  active: true,
                  is_default: true,
                  product_variant_options: [{ option_value_id: "ov-serum-30", product_option_values: { id: "ov-serum-30", value: "30 mL", option_group_id: "og-serum-size" } }],
                },
              ],
            }
          : {}),
        custom_content: { related: { mode: "manual", ids: ROUTINE.filter((id) => id !== item.id).map(demoId) } },
      },
    };
  }),
  sections: {
    dewe_bestsellers: { source: "manual", productIds: items.map((i) => demoId(i.id)) },
    dewe_benefits: { productIds: [demoId("serum")] },
  },
  headerPages: [
    {
      title: "SHOP",
      slug: "",
      href: "/collections/all",
      children: [
        { title: "All Products", slug: "", href: "/collections/all" },
        { title: "Bestsellers", slug: "", href: "/#bestsellers" },
        { title: "Glass Skin Routine", slug: "", href: "/#routine" },
      ],
    },
    { title: "COLLECTIONS", slug: "", href: "/#collection" },
    { title: "ABOUT", slug: "", href: "/#story" },
  ],
};
