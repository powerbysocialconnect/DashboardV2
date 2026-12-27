/**
 * Demo shop for the theme picker picture and /theme-preview/fresh-and-fit?showcase=1.
 * Cutshift is an invented shop; its photos are the demo's own.
 */
import type { ThemeShowcase } from "@/lib/themes/showcase";

const img = (file: string) => `/themes/fresh-and-fit/img/${file}`;
const CATEGORIES = ["Tees", "Layers", "Bottoms", "Accessories"];
const SIZES = ["S", "M", "L", "XL"];

/** slug, name, price, was-price (0 = none), category, description */
const PRODUCTS: [string, string, number, number, string, string][] = [
  ["wash-tee", "Wash Tee", 32, 0, "tees", "Washed black crew-neck tee with a small off-white twin mark on the chest."],
  ["weld-hoodie", "Weld Hoodie", 68, 0, "layers", "Black pullover hoodie with a tonal twin mark, drawcords and a front pouch pocket."],
  ["twin-mark-cap", "Twin Mark Cap", 26, 0, "accessories", "Black cap with a curved brim and the white twin mark at the front."],
  ["contour-tee", "Contour Tee", 34, 42, "tees", "Rust-brown crew-neck tee with an off-white contour-line print across the front."],
  ["pitch-work-jacket", "Pitch Work Jacket", 98, 0, "layers", "Washed black work jacket with a collar, button front and four patch pockets."],
  ["yard-zip-hoodie", "Yard Zip Hoodie", 74, 0, "layers", "Grey marl hoodie with a full-length zip, drawcords and front pockets."],
  ["survey-tee", "Survey Tee", 34, 0, "tees", "Off-white crew-neck tee with a black geometric line print on the front."],
  ["night-watch-beanie", "Night Watch Beanie", 22, 0, "accessories", "Navy ribbed beanie with a deep turn-up."],
  ["shift-cargo-trousers", "Shift Cargo Trousers", 76, 0, "bottoms", "Washed black wide-leg cargo trousers with side pockets and panelled knees."],
  ["pine-heavy-hoodie", "Pine Heavy Hoodie", 68, 0, "layers", "Dark green pullover hoodie with drawcords and a front pouch pocket."],
  ["dock-stripe-tee", "Dock Stripe Tee", 38, 0, "tees", "Crew-neck tee with broad navy and off-white stripes."],
  ["steel-zip-overshirt", "Steel Zip Overshirt", 82, 0, "layers", "Faded blue overshirt with a collar, full-length zip and one chest pocket."],
  ["track-crew-socks", "Track Crew Socks", 12, 0, "accessories", "Off-white ribbed crew socks with two black stripes at the top."],
  ["foundry-crew", "Foundry Crew", 54, 64, "layers", "Burgundy crew-neck sweatshirt with ribbed cuffs and hem."],
  ["field-utility-vest", "Field Utility Vest", 72, 0, "layers", "Olive utility vest with a front zip, four flap pockets and a metal D-ring."],
  ["quarry-cargo-shorts", "Quarry Cargo Shorts", 52, 0, "bottoms", "Stone cargo shorts with a button waist and side pockets."],
  ["twin-mark-long-sleeve", "Twin Mark Long Sleeve", 42, 0, "tees", "Washed black long-sleeve tee with two off-white stripes on one sleeve."],
  ["transfer-sling-bag", "Transfer Sling Bag", 36, 0, "accessories", "Black sling bag with a zip front pocket, adjustable strap and small twin mark."],
  ["dune-hoodie", "Dune Hoodie", 68, 0, "layers", "Sand pullover hoodie with drawcords and a front pouch pocket."],
  ["offcut-canvas-tote", "Offcut Canvas Tote", 24, 0, "accessories", "Natural canvas tote with two carry handles and a black twin mark on the front."],
];

/** A size picker for clothing, as the demo shows it. */
function sizes(slug: string) {
  const values = SIZES.map((value, position) => ({ id: `${slug}-${value}`, value, position }));
  return {
    has_variants: true,
    product_option_groups: [{ id: `${slug}-size`, name: "Size", position: 0, product_option_values: values }],
    product_variants: values.map((v) => ({
      id: `${v.id}-variant`,
      price: null,
      stock: 8,
      is_active: true,
      product_variant_options: [{ option_value_id: v.id }],
    })),
  };
}

export const showcase: ThemeShowcase = {
  storeName: "Cutshift",
  categories: CATEGORIES.map((name) => ({ name, image: img("wash-tee-800.webp") })),
  products: PRODUCTS.map(([slug, name, price, was, category, description]) => ({
    name,
    price,
    ...(was ? { compareAtPrice: was } : {}),
    image: img(`${slug}-800.webp`),
    description,
    extra: {
      category_id: `showcase-cat-${CATEGORIES.findIndex((c) => c.toLowerCase() === category) + 1}`,
      ...(category === "accessories" ? {} : sizes(slug)),
    },
  })),
  headerPages: [
    ...CATEGORIES.map((title) => ({ title, slug: "", href: `/collections/${title.toLowerCase()}` })),
    { title: "FAQ & Contact", slug: "faq", href: "/faq" },
  ],
  socialLinks: {
    youtube: "https://www.youtube.com",
    instagram: "https://www.instagram.com",
    x: "https://x.com",
  },
  sections: {
    header: { logoImage: img("cutshift-wordmark.svg") },
    footer: {
      links: [
        { label: "Terms of Service", link: "/terms" },
        { label: "Refund policy", link: "/refund-policy" },
      ],
    },
  },
  byDefault: true,
};
