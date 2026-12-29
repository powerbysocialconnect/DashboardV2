/**
 * ZUREA sample catalogue for fresh stores and /theme-preview/zurea.
 *
 * Intentional rules from Stage 2 brief & THEME_STANDARD.md:
 * - NO crossed-out prices (compareAtPrice is omitted on all sample products).
 * - NO invented reviews, ratings, sale badges, or best-seller claims.
 * - All items are normal editable items flagged is_demo = true when seeded.
 */
import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/zurea/products";
const SIZES = ["XS", "S", "M", "L", "XL"];

function skirtExtra() {
  const colorGroupId = "zu-og-skirt-0";
  const sizeGroupId = "zu-og-skirt-1";
  const colorValId = "zu-ov-skirt-color-0";
  return {
    category_id: "showcase-cat-2",
    product_option_groups: [
      {
        id: colorGroupId,
        name: "Color",
        position: 0,
        product_option_values: [{ id: colorValId, value: "Black" }],
      },
      {
        id: sizeGroupId,
        name: "Size",
        position: 1,
        product_option_values: SIZES.map((s, i) => ({ id: `zu-ov-skirt-size-${i}`, value: s })),
      },
    ],
    product_variants: SIZES.map((s, i) => ({
      id: `zu-var-skirt-${i}`,
      sku: `ZU-SKIRT-${s}`,
      price: 54,
      compare_at_price: null,
      stock: 10,
      active: true,
      is_default: s === "M",
      product_variant_options: [
        { option_value_id: colorValId, product_option_values: { id: colorValId, value: "Black", option_group_id: colorGroupId } },
        { option_value_id: `zu-ov-skirt-size-${i}`, product_option_values: { id: `zu-ov-skirt-size-${i}`, value: s, option_group_id: sizeGroupId } },
      ],
    })),
  };
}

export const zureaShowcase: ThemeShowcase = {
  storeName: "ZUREA",
  byDefault: true,
  categories: [
    { name: "All Clothing", image: `${IMG}/camp-shirt.webp` },
    { name: "Skirts & Dresses", image: `${IMG}/tailored-skirt-front.webp` },
    { name: "Shoes", image: `${IMG}/suede-trainers.webp` },
    { name: "Bags", image: `${IMG}/office-tote.webp` },
    { name: "Accessories", image: `${IMG}/twill-cap.webp` },
    { name: "Watch", image: "/themes/zurea/categories/watches.webp" },
  ],
  products: [
    { name: "Botanical Cami", price: 24, image: `${IMG}/botanical-cami.webp`, description: "Botanical Cami from the sample collection.", extra: { stock: 12, category_id: "showcase-cat-1" } },
    { name: "Printed Camp Shirt", price: 38, image: `${IMG}/camp-shirt.webp`, description: "Printed Camp Shirt from the sample collection.", extra: { stock: 10, category_id: "showcase-cat-1" } },
    { name: "Graphic Print Tee", price: 26, image: `${IMG}/graphic-tee.webp`, description: "Graphic Print Tee from the sample collection.", extra: { stock: 14, category_id: "showcase-cat-1" } },
    { name: "Pocket Crew Tee", price: 22, image: `${IMG}/pocket-tee.webp`, description: "Pocket Crew Tee from the sample collection.", extra: { stock: 16, category_id: "showcase-cat-1" } },
    { name: "Two-Tone Twill Cap", price: 18, image: `${IMG}/twill-cap.webp`, description: "Two-Tone Twill Cap from the sample collection.", extra: { stock: 15, category_id: "showcase-cat-5" } },
    { name: "Light Denim Jacket", price: 64, image: `${IMG}/denim-jacket.webp`, description: "Light Denim Jacket from the sample collection. Currently out of stock.", extra: { stock: 0, category_id: "showcase-cat-1" } },
    { name: "Structured Office Tote", price: 52, image: `${IMG}/office-tote.webp`, description: "Structured Office Tote from the sample collection.", extra: { stock: 9, category_id: "showcase-cat-4" } },
    { name: "Suede Casual Trainers", price: 49, image: `${IMG}/suede-trainers.webp`, description: "Suede Casual Trainers from the sample collection.", extra: { stock: 11, category_id: "showcase-cat-3" } },
    {
      name: "Tailored A-Line Skirt",
      price: 54,
      image: `${IMG}/tailored-skirt-front.webp`,
      gallery: [`${IMG}/tailored-skirt-angle.webp`, `${IMG}/tailored-skirt-detail.webp`],
      description: "Tailored A-Line Skirt in Black. Available in sizes XS to XL.",
      extra: { stock: 10, ...skirtExtra() },
    },
    { name: "Pleated Midi Skirt", price: 58, image: `${IMG}/pleated-midi.webp`, description: "Pleated Midi Skirt from the sample collection.", extra: { stock: 8, category_id: "showcase-cat-2" } },
    { name: "Ivory Rib Tank", price: 28, image: `${IMG}/ribbed-tank.webp`, description: "Ivory Rib Tank from the sample collection.", extra: { stock: 12, category_id: "showcase-cat-1" } },
    { name: "Pointed Slingbacks", price: 64, image: `${IMG}/slingbacks.webp`, description: "Pointed Slingbacks from the sample collection.", extra: { stock: 7, category_id: "showcase-cat-3" } },
    { name: "Curved Shoulder Bag", price: 48, image: `${IMG}/shoulder-bag.webp`, description: "Curved Shoulder Bag from the sample collection.", extra: { stock: 9, category_id: "showcase-cat-4" } },
    { name: "Woven Blazer", price: 84, image: `${IMG}/woven-blazer.webp`, description: "Woven Blazer from the sample collection.", extra: { stock: 6, category_id: "showcase-cat-1" } },
    { name: "Slim Leather Belt", price: 26, image: `${IMG}/leather-belt.webp`, description: "Slim Leather Belt from the sample collection.", extra: { stock: 15, category_id: "showcase-cat-5" } },
    { name: "Square-Toe Flats", price: 58, image: `${IMG}/ballet-flats.webp`, description: "Square-Toe Flats from the sample collection.", extra: { stock: 8, category_id: "showcase-cat-3" } },
    { name: "Sculpted Hoops", price: 24, image: `${IMG}/silver-hoops.webp`, description: "Sculpted Hoops from the sample collection.", extra: { stock: 14, category_id: "showcase-cat-5" } },
  ],
  headerPages: [],
  footerPages: [],
};

export default zureaShowcase;

export const showcase = zureaShowcase;
