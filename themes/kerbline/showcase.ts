import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/kerbline";
const SIZES = ["S", "M", "L", "XL"];
const HEX: Record<string, string> = {
  Black: "#101110",
  Chalk: "#EFEFEC",
  "Washed black": "#2B2D2B",
  "Acid lime": "#D9FF39",
  Charcoal: "#454943",
  Slate: "#5A626A",
}; // pc-allow: garment colours for sample product dots, not theme colours

type Group = { name: "Colour" | "Size"; values: string[] };

function options(key: string, price: number, groups: Group[], size: string) {
  const made = groups.map((group, position) => ({
    id: `og-${key}-${position}`,
    name: group.name,
    position,
    product_option_values: group.values.map((value, i) => ({ id: `ov-${key}-${position}-${i}`, value })),
  }));
  const combos = made.reduce<Array<Array<{ group: string; id: string; value: string }>>>(
    (rows, g) => rows.flatMap((row) => g.product_option_values.map((v) => [...row, { group: g.id, ...v }])),
    [[]]
  );
  const first = (combo: (typeof combos)[number]) =>
    combo.every((v) => {
      const values = made.find((g) => g.id === v.group)!.product_option_values;
      return values.some((x) => x.value === size) ? v.value === size : values[0].id === v.id;
    });
  const start = Math.max(0, combos.findIndex(first));
  return {
    product_option_groups: made,
    product_variants: combos.map((combo, i) => ({
      id: `var-${key}-${i}`,
      sku: `KL-${key}-${i}`,
      price,
      compare_at_price: null,
      stock: 5,
      active: true,
      is_default: i === start,
      product_variant_options: combo.map((v) => ({
        option_value_id: v.id,
        product_option_values: { id: v.id, value: v.value, option_group_id: v.group },
      })),
    })),
  };
}

const colour = (...values: string[]): Group => ({ name: "Colour", values });
const size: Group = { name: "Size", values: SIZES };
const file = (name: string, ext = "png") => `${IMG}/${name}.${ext}`;

const items: Array<{
  slug: string;
  name: string;
  price: number;
  card: string;
  photos: string[];
  category: number;
  groups: Group[];
  colourLabel: string;
  extra?: Record<string, unknown>;
  content?: Record<string, unknown>;
  description?: string;
}> = [
  {
    slug: "yard-shell",
    name: "YARD SHELL",
    price: 95,
    card: "yard-shell",
    photos: ["yard-front", "yard-back", "yard-detail"],
    category: 1,
    groups: [colour("Black", "Charcoal"), size],
    colourLabel: "Black",
    description:
      "Three-layer nylon utility jacket with storm flap, concealed zip pockets and adjustable hem drawcord. Sample copy: replace with your own product details.",
    extra: { new_arrival: true },
    content: {
      collection_label: "Drop 01 / Switchyard",
      tabs: { details: { intro: "100% recycled ripstop nylon with DWR finish. Two-way front zip and articulated sleeves." } },
      related: { mode: "manual", ids: ["showcase-prod-3", "showcase-prod-4"] },
    },
  },
  {
    slug: "block-tee",
    name: "BLOCK TEE",
    price: 34,
    card: "block-tee",
    photos: ["block-tee"],
    category: 2,
    groups: [colour("Chalk", "Black"), size],
    colourLabel: "Chalk",
    extra: { new_arrival: true },
  },
  {
    slug: "rail-cargo",
    name: "RAIL CARGO",
    price: 72,
    card: "rail-cargo",
    photos: ["rail-cargo", "related-rail"],
    category: 3,
    groups: [colour("Black", "Slate"), size],
    colourLabel: "Black",
    extra: { new_arrival: true },
  },
  {
    slug: "six-panel-cap",
    name: "SIX PANEL CAP",
    price: 28,
    card: "six-panel-cap",
    photos: ["six-panel-cap", "related-six-panel"],
    category: 4,
    groups: [colour("Washed black", "Acid lime")],
    colourLabel: "Washed black",
    extra: { new_arrival: true },
  },
  {
    slug: "voltage-shell",
    name: "VOLTAGE SHELL",
    price: 110,
    card: "voltage-shell",
    photos: ["voltage-shell"],
    category: 1,
    groups: [colour("Black", "Acid lime"), size],
    colourLabel: "Black / Lime",
  },
  {
    slug: "grade-hoodie",
    name: "GRADE HOODIE",
    price: 68,
    card: "grade-hoodie",
    photos: ["grade-hoodie"],
    category: 2,
    groups: [colour("Charcoal", "Black"), size],
    colourLabel: "Charcoal",
  },
  {
    slug: "shift-overshirt",
    name: "SHIFT OVERSHIRT",
    price: 78,
    card: "shift-overshirt",
    photos: ["shift-overshirt"],
    category: 1,
    groups: [colour("Slate", "Black"), size],
    colourLabel: "Slate",
  },
  {
    slug: "transit-pouch",
    name: "TRANSIT POUCH",
    price: 36,
    card: "transit-pouch",
    photos: ["transit-pouch"],
    category: 4,
    groups: [colour("Black")],
    colourLabel: "Black",
  },
];

const all = "/collections/all";

const posts = (
  [
    ["switchyard-drop-01", "Drop 01: Switchyard", "Utility layers and technical shells cut for movement between stops.", "featured-drop.png", "Model seated in black technical shell jacket"],
    ["ripstop-care-notes", "Caring for ripstop nylon", "Cold rinses and line drying preserve DWR coatings across seasons.", "yard-detail.png", "Close-up of nylon shell seam and zip pocket"],
    ["city-layering-system", "Building a city layering system", "How three core pieces cover changing weather without bulk.", "voltage-shell.png", "Black and lime technical shell"],
  ] as const
).map(([slug, title, summary, photo, coverAlt], i) => ({
  id: `showcase-post-${i + 1}`,
  slug,
  title,
  summary,
  coverUrl: `${IMG}/${photo}`,
  coverAlt,
  category: { id: "showcase-blog-drops", slug: "drops", name: "Drops" },
  authorName: "",
  publishedAt: `2026-0${5 - i}-12T09:00:00.000Z`,
  readingMinutes: 2,
  bodyHtml: `<p>${summary}</p><p>This is a sample post. Write your own in Dashboard &gt; Blog.</p>`,
}));

export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "KERBLINE",
  categories: [
    { name: "Outerwear", image: file("yard-shell") },
    { name: "Tops", image: file("block-tee") },
    { name: "Bottoms", image: file("rail-cargo") },
    { name: "Accessories", image: file("six-panel-cap") },
  ],
  products: items.map((item) => ({
    name: item.name,
    price: item.price,
    image: file(item.photos[0]),
    gallery: item.photos.slice(1).map((p) => file(p)),
    description: item.description ?? "A sample product description. Yours comes from Dashboard > Products.",
    extra: {
      ...options(item.slug, item.price, item.groups, "M"),
      category_id: `showcase-cat-${item.category}`,
      card_image: file(item.card),
      custom_content: { swatches: HEX, colour_label: item.colourLabel, ...item.content },
      ...item.extra,
    },
  })),
  posts,
  demoPages: {
    about: [
      {
        id: "demo-story",
        type: "image_text",
        heading: "BUILT FOR THE CITY.",
        content: "Kerbline designs small-batch utility layers, nylon shells and heavyweight jersey built for everyday movement.",
        image_url: `${IMG}/featured-drop.png`,
        image_alt: "Model seated in black technical shell jacket and charcoal cargo trousers",
        image_position: "left",
        ctaLabel: "Shop the drop",
        ctaLink: all,
      },
    ],
    contact: [{ id: "demo-contact", type: "contact_form", form_heading: "Get in touch." }],
  },
  socialLinks: { instagram: "https://www.instagram.com/" },
  headerPages: [
    { title: "Home", slug: "", href: "/" },
    {
      title: "Catalog",
      slug: "",
      href: all,
      children: [
        { title: "Shop all", slug: "", href: all },
        { title: "Outerwear", slug: "", href: `${all}?cat=Outerwear` },
        { title: "New arrivals", slug: "", href: `${all}?cat=New` },
      ],
    },
    { title: "About", slug: "about" },
  ],
};
