import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/overprint/products";
const SIZES = ["XS", "S", "M", "L", "XL", "2XL"];
const HEX: Record<string, string> = {
  "Washed black": "#222222",
  Black: "#0B0B0B",
  "Paper cream": "#E9DFCC",
  "Press grey": "#777777",
  Charcoal: "#3A3A3A",
  "Washed slate": "#545454",
  Olive: "#535446",
  Oxblood: "#592934",
  Ash: "#A6A6A6",
  Heather: "#8D8D8D",
}; // pc-allow: garment colours for sample product dots, not theme colours

type Group = { name: "Colour" | "Size"; values: string[] };

function options(
  key: string,
  price: number,
  compareAt: number | null,
  groups: Group[],
  defaultSize: string,
  soldOutSizes: string[] = []
) {
  const made = groups.map((group, position) => ({
    id: `op-og-${key}-${position}`,
    name: group.name,
    position,
    product_option_values: group.values.map((value, i) => ({ id: `op-ov-${key}-${position}-${i}`, value })),
  }));
  const combos = made.reduce<Array<Array<{ group: string; id: string; value: string }>>>(
    (rows, g) => rows.flatMap((row) => g.product_option_values.map((v) => [...row, { group: g.id, ...v }])),
    [[]]
  );
  const first = (combo: (typeof combos)[number]) =>
    combo.every((v) => {
      const values = made.find((g) => g.id === v.group)!.product_option_values;
      return values.some((x) => x.value === defaultSize) ? v.value === defaultSize : values[0].id === v.id;
    });
  const start = Math.max(0, combos.findIndex(first));
  return {
    product_option_groups: made,
    product_variants: combos.map((combo, i) => {
      const sizeVal = combo.find((v) => made.find((g) => g.id === v.group)?.name === "Size")?.value;
      const isSold = Boolean(sizeVal && soldOutSizes.includes(sizeVal));
      return {
        id: `op-var-${key}-${i}`,
        sku: `DR-${key}-${i}`,
        price,
        compare_at_price: compareAt,
        stock: isSold ? 0 : 8,
        active: true,
        is_default: i === start,
        product_variant_options: combo.map((v) => ({
          option_value_id: v.id,
          product_option_values: { id: v.id, value: v.value, option_group_id: v.group },
        })),
      };
    }),
  };
}

const colour = (...values: string[]): Group => ({ name: "Colour", values });
const sizeGroup: Group = { name: "Size", values: SIZES };
const file = (name: string) => `${IMG}/${name}.webp`;

const items: Array<{
  slug: string;
  name: string;
  price: number;
  compareAt?: number;
  photos: string[];
  category: number;
  groups: Group[];
  soldOut?: string[];
  oneSize?: boolean;
  description?: string;
  section?: string;
}> = [
  // New Drops (8)
  {
    slug: "target-tee",
    name: "Target Tee",
    price: 38,
    compareAt: 48,
    photos: ["target-tee", "target-tee-back"],
    category: 1,
    groups: [colour("Washed black", "Paper cream", "Press grey"), sizeGroup],
    soldOut: ["XL"],
    section: "drops",
    description: "Heavyweight cotton with a small registration target on the front and an oversized two-tone print across the back. Cut boxy with a dropped shoulder.",
  },
  { slug: "proof-cap", name: "Proof Cap", price: 28, photos: ["proof-cap"], category: 4, groups: [colour("Black", "Press grey")], oneSize: true, section: "drops" },
  { slug: "frequency-hoodie", name: "Frequency Hoodie", price: 72, photos: ["frequency-hoodie"], category: 2, groups: [colour("Charcoal", "Black", "Ash"), sizeGroup], section: "drops" },
  { slug: "offset-sweatpant", name: "Offset Sweatpant", price: 58, compareAt: 68, photos: ["offset-sweatpant"], category: 3, groups: [colour("Black", "Heather"), sizeGroup], section: "drops" },
  { slug: "rotation-tee", name: "Rotation Tee", price: 42, photos: ["rotation-tee"], category: 1, groups: [colour("Paper cream", "Black"), sizeGroup], section: "drops" },
  { slug: "cropmark-crew", name: "Cropmark Crew", price: 58, compareAt: 68, photos: ["cropmark-crew"], category: 2, groups: [colour("Washed slate", "Paper cream"), sizeGroup], section: "drops" },
  { slug: "plate-cargo-short", name: "Plate Cargo Short", price: 52, photos: ["plate-cargo-short"], category: 3, groups: [colour("Black", "Olive"), sizeGroup], section: "drops" },
  { slug: "grid-long-sleeve", name: "Grid Long Sleeve", price: 46, photos: ["grid-long-sleeve"], category: 1, groups: [colour("Black", "Paper cream"), sizeGroup], section: "drops" },
  // Second Pass (5)
  { slug: "scanline-tee", name: "Scanline Tee", price: 42, photos: ["scanline-tee"], category: 1, groups: [colour("Oxblood", "Black"), sizeGroup], section: "second-pass" },
  { slug: "nightshift-zip", name: "Nightshift Zip", price: 74, compareAt: 88, photos: ["nightshift-zip"], category: 2, groups: [colour("Black", "Press grey"), sizeGroup], section: "second-pass" },
  { slug: "orbit-work-pant", name: "Orbit Work Pant", price: 65, photos: ["orbit-work-pant"], category: 3, groups: [colour("Olive", "Black"), sizeGroup], section: "second-pass" },
  { slug: "orbital-tote", name: "Orbital Tote", price: 24, photos: ["orbital-tote"], category: 4, groups: [colour("Black")], oneSize: true, section: "second-pass" },
  { slug: "orbit-coach-jacket", name: "Orbit Coach Jacket", price: 98, photos: ["orbit-coach-jacket"], category: 2, groups: [colour("Black", "Charcoal"), sizeGroup], section: "second-pass" },
  // Classics (5)
  { slug: "print-spec-tee", name: "Print Spec Tee", price: 40, photos: ["print-spec-tee"], category: 1, groups: [colour("Paper cream", "Black", "Heather"), sizeGroup], section: "classics" },
  { slug: "register-rib-tank", name: "Register Rib Tank", price: 29, compareAt: 36, photos: ["register-rib-tank"], category: 1, groups: [colour("Black", "Paper cream"), sizeGroup], section: "classics" },
  { slug: "baseline-jogger", name: "Baseline Jogger", price: 55, photos: ["baseline-jogger"], category: 3, groups: [colour("Heather", "Black"), sizeGroup], section: "classics" },
  { slug: "broken-check-scarf", name: "Broken Check Scarf", price: 32, photos: ["broken-check-scarf"], category: 4, groups: [colour("Black", "Paper cream")], oneSize: true, section: "classics" },
  { slug: "crosshair-cap", name: "Crosshair Cap", price: 32, photos: ["crosshair-cap"], category: 4, groups: [colour("Charcoal", "Black")], oneSize: true, section: "classics" },
];

/** The demo's "Pairs well" row, in its order. */
const PAIRS = ["proof-cap", "frequency-hoodie", "plate-cargo-short", "orbit-work-pant"];

const all = "/collections/all";

export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "Dead Register",
  // The demo shop really runs this offer; a new store starts without one.
  sections: {
    announcement_bar: { marqueeSecondText: "20% Off Your First Order With FIRSTPASS" },
    overprint_collections: {
      tiles: [
        { title: "Press Room", image: "/themes/overprint/collections/press-room.jpg", alt: "Press Room streetwear portrait in print shop", link: "/collections/all", focus: "center 22%" },
        { title: "Concrete Club", image: "/themes/overprint/collections/concrete-club.jpg", alt: "Concrete Club heavyweight hoodie under concrete bridge", link: "/collections/all", focus: "center 22%" },
        { title: "After Hours", image: "/themes/overprint/collections/after-hours.jpg", alt: "After Hours tee on night transit stairwell", link: "/collections/all", focus: "center 22%" },
      ],
    },
    overprint_promo_popup: {
      tabLabel: "20% OFF",
      headline: "20% OFF",
      copy: "Take 20% off your first order.",
      code: "FIRSTPASS",
    },
  },
  categories: [
    { name: "Tees", image: file("target-tee") },
    { name: "Hoodies & Fleece", image: file("frequency-hoodie") },
    { name: "Bottoms", image: file("offset-sweatpant") },
    { name: "Accessories", image: file("proof-cap") },
  ],
  products: items.map((item) => ({
    name: item.name,
    price: item.price,
    image: file(item.photos[0]),
    gallery: item.photos.slice(1).map(file),
    description: item.description ?? "Heavyweight streetwear garment screen printed in small batches at the studio. Sample description: replace in Dashboard > Products.",
    extra: {
      ...options(item.slug, item.price, item.compareAt ?? null, item.groups, "M", item.soldOut ?? []),
      category_id: `op-cat-${item.category}`,
      card_image: file(item.photos[0]),
      compare_at_price: item.compareAt ?? null,
      custom_content: {
        swatches: HEX,
        section: item.section,
        one_size: Boolean(item.oneSize),
        small: ["proof-cap", "crosshair-cap"].includes(item.slug) || undefined,
        pair: PAIRS.indexOf(item.slug) + 1 || undefined,
        back_image: item.photos[1] ? file(item.photos[1]) : undefined,
      },
    },
  })),
  demoPages: {
    about: [
      {
        id: "op-about-story",
        type: "image_text",
        heading: "BUILT ON THE PRESS.",
        content: "From first pull to final pass. Small-batch screen printing on heavyweight garments.",
        image_url: "/themes/overprint/story/studio-desktop.jpg",
        image_alt: "Printmaker pulling ink across a screen inside the studio",
        image_position: "left",
        ctaLabel: "Shop the drop",
        ctaLink: all,
      },
    ],
    contact: [{ id: "op-contact-form", type: "contact_form", form_heading: "Get in touch." }],
  },
  socialLinks: { instagram: "https://www.instagram.com/", youtube: "https://www.youtube.com/" },
  headerPages: [
    {
      title: "Collections",
      slug: "",
      href: all,
      children: [
        { title: "New drops", slug: "", href: all },
        { title: "Press Room", slug: "", href: `${all}?cat=Tees` },
        { title: "Concrete Club", slug: "", href: `${all}?cat=Hoodies+%26+Fleece` },
        { title: "After Hours", slug: "", href: `${all}?cat=Bottoms` },
      ],
    },
    { title: "Classics", slug: "", href: all },
    { title: "Our story", slug: "about" },
    { title: "Contact", slug: "contact" },
  ],
};
