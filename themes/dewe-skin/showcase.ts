import type { ThemeShowcase } from "@/lib/themes/showcase";

/** The demo store: the four products, menu and footer of the approved design. */
const IMG = "/themes/dewe-skin";

type Item = { id: string; name: string; price: number; category: number; use: string };

// In the order of the home page row.
const items: Item[] = [
  { id: "serum", name: "Glass Skin Glow Serum", price: 38, category: 2, use: "After cleansing, press serum into your skin. Follow with water cream and sunscreen." },
  { id: "water-cream", name: "Hydrating Water Cream", price: 42, category: 3, use: "After cleansing, press in the glow serum and finish with a layer of water cream." },
  { id: "rice-cleanser", name: "Gentle Rice Cleanser", price: 28, category: 1, use: "Start with the rice cleanser, then layer essence under your water cream." },
  { id: "vitamin-c", name: "Vitamin C Brightening Essence", price: 35, category: 2, use: "Start with the rice cleanser, then layer essence under your water cream." },
];

/** "Complete your routine" shows these, in the design's order. */
const ROUTINE = ["rice-cleanser", "vitamin-c", "water-cream", "serum"];
/** A plain page of headings and words, editable in Dashboard > Pages. */
const demoPage = (id: string, blocks: Array<[string, string]>) =>
  blocks.map(([heading, content], i) => ({ id: `${id}-${i}`, type: "rich_text", heading, content }));

const demoId = (id: string) => `showcase-prod-${items.findIndex((i) => i.id === id) + 1}`;

export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "DEWÉ SKIN",
  categories: [
    { name: "Cleansers", image: `${IMG}/product/routine/rice-cleanser.webp` },
    { name: "Serums and essences", image: `${IMG}/product/routine/serum.webp` },
    { name: "Moisturisers", image: `${IMG}/product/routine/water-cream.webp` },
  ],
  products: items.map((item) => {
    const serum = item.id === "serum";
    return {
      name: item.name,
      price: item.price,
      image: serum ? `${IMG}/product/gallery/serum-hero.webp` : `${IMG}/product/routine/${item.id}.webp`,
      gallery: serum ? [`${IMG}/product/gallery/serum-flatlay.webp`, `${IMG}/product/gallery/serum-drop.webp`] : [],
      description: serum ? "A silky serum that slips into your daily routine and leaves a fresh, dewy finish. Layer it under water cream." : "",
      extra: {
        category_id: `showcase-cat-${item.category}`,
        card_image: `${IMG}/bestsellers/${item.id}.webp`,
        range_image: `${IMG}/product/routine/${item.id}.webp`,
        pairs_image: `${IMG}/cart/pairs/${item.id}.webp`,
        bag_image: serum ? `${IMG}/cart/items/serum.webp` : `${IMG}/cart/pairs/${item.id}.webp`,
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
        custom_content: { details: { intro: item.use }, related: { mode: "manual", ids: ROUTINE.filter((id) => id !== item.id).map(demoId) } },
      },
    };
  }),
  sections: {
    dewe_bestsellers: { source: "manual", productIds: items.map((i) => demoId(i.id)) },
    dewe_benefits: { productIds: [demoId("serum")] },
  },
  // Sample pages the owner rewrites. They promise nothing about money off, delivery or returns.
  demoPages: {
    about: demoPage("demo-about", [
      ["Our story", "Inspired by Korean skincare rituals, we pair rice and gentle botanicals with textures you’ll look forward to using."],
      ["A simple routine", "Cleanse, layer a serum or essence, then finish with a water cream."],
    ]),
    contact: [{ id: "demo-contact", type: "contact_form", form_heading: "CONTACT US" }],
    faq: demoPage("demo-faq", [
      ["What order do I use the products in?", "Cleanser first, then serum or essence, then water cream, with sunscreen in the morning."],
      ["Where do I find the ingredients?", "Check the ingredient list on the pack before you use a product, and try a small patch first if your skin is sensitive."],
      ["How long does delivery take?", "Delivery options and costs are shown at checkout."],
    ]),
    "shipping-and-returns": demoPage("demo-shipping", [
      ["Shipping", "Delivery options and costs are shown at checkout before you pay."],
      ["Returns", "Get in touch with any question about a return."],
    ]),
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
