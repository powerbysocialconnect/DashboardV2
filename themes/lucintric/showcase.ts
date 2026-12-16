import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/lucintric";
const SIZES = ["XXS", "XS", "S", "M", "L", "XL"];
const HEX: Record<string, string> = { Slate: "#566278", Black: "#171717", Clay: "#90766c", "Deep olive": "#484e45", Chalk: "#e6e0d5" }; // pc-allow: garment colours for the sample product dots, not theme colours

type Group = { name: "Colour" | "Size"; values: string[] };

/** Colour and size options with every combination in stock, so the demo asks the same questions a real shop would. */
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
      // Start on the model's size where there is one, else on each option's first value.
      return values.some((x) => x.value === size) ? v.value === size : values[0].id === v.id;
    });
  const start = combos.findIndex(first);
  return {
    product_option_groups: made,
    product_variants: combos.map((combo, i) => ({
      id: `var-${key}-${i}`,
      sku: `DEMO-${key}-${i}`,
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
const file = (name: string) => `${IMG}/${name}.webp`;

/** The design's eight pieces. The first five also fill "Shop the range". */
const items: Array<{
  slug: string;
  name: string;
  price: number;
  /** The photo in the shop grid. */
  card: string;
  range?: string;
  /** Product page photos, first one first. */
  photos: string[];
  bag?: string;
  category: number;
  groups: Group[];
  extra?: Record<string, unknown>;
  content?: Record<string, unknown>;
  description?: string;
}> = [
  { slug: "form-cycle-short", name: "Form Cycle Short", price: 50, card: "cycle-short", range: "range-cycle-short", photos: ["look-cycle-short", "cycle-short"], category: 2, groups: [size, colour("Black", "Deep olive")] },
  {
    slug: "axis-crossback-bra",
    name: "Axis Crossback Bra",
    price: 32.95,
    card: "axis-bra",
    range: "range-axis-bra",
    photos: ["axis-front", "axis-side", "axis-back", "axis-strap"],
    bag: "bag-axis-bra",
    category: 1,
    groups: [colour("Slate", "Black", "Clay", "Deep olive", "Chalk"), size],
    description:
      "A scoop front and slim crossed straps keep the fit light for studio sessions. Cut from a smooth stretch fabric with a wide underband. This is sample copy: yours comes from Dashboard > Products.",
    extra: { new_arrival: true },
    content: {
      collection_label: "Light-support studio bra",
      tabs: { details: { intro: "Light support, scoop neckline and crossed back straps. Machine wash cold and air dry." } },
      related: { mode: "manual", ids: ["showcase-prod-1", "showcase-prod-3"] },
    },
  },
  { slug: "form-legging", name: "Form Legging", price: 46.95, card: "form-legging", range: "range-form-legging", photos: ["look-form-legging", "form-legging"], bag: "bag-form-legging", category: 2, groups: [size, colour("Black", "Slate", "Deep olive")] },
  { slug: "fold-studio-crop", name: "Fold Studio Crop", price: 40, card: "fold-crop", range: "range-fold-crop", photos: ["fold-crop"], category: 1, groups: [colour("Clay", "Black"), size] },
  { slug: "line-unitard", name: "Line Unitard", price: 58, card: "line-unitard", range: "range-line-unitard", photos: ["line-unitard"], category: 3, groups: [colour("Black", "Deep olive"), size] },
  { slug: "axis-studio-set", name: "Axis Studio Set", price: 79.9, card: "studio-set", photos: ["studio-set"], category: 3, groups: [colour("Slate", "Black"), size] },
  { slug: "studio-crew-socks", name: "Studio Crew Socks", price: 14, card: "crew-socks", photos: ["crew-socks"], bag: "bag-crew-socks", category: 4, groups: [colour("Chalk", "Black")] },
  { slug: "training-loop", name: "Training Loop", price: 18, card: "training-loop", photos: ["training-loop"], bag: "bag-training-loop", category: 4, groups: [colour("Black", "Deep olive")] },
];

const all = "/collections/all";

/** Demo blog posts: sample words only, for the design preview. */
const posts = (
  [
    ["layering-for-the-studio", "Layering for the studio", "A light layer for the way in, and what comes off at the door.", "editorial", "Two people in studio layers walking down a stone hall"],
    ["caring-for-stretch-fabric", "Caring for stretch fabric", "Cool washes and air drying help studio pieces keep their shape.", "menu-studio", "Model stretching in a studio top"],
    ["what-to-pack-for-class", "What to pack for class", "A short list for the bag by the door.", "contact-studio", "Studio scene with activewear"],
  ] as const
).map(([slug, title, summary, photo, coverAlt], i) => ({
  id: `showcase-post-${i + 1}`,
  slug,
  title,
  summary,
  coverUrl: file(photo),
  coverAlt,
  category: { id: "showcase-blog-studio", slug: "studio", name: "Studio" },
  authorName: "",
  publishedAt: `2026-0${5 - i}-12T09:00:00.000Z`,
  readingMinutes: 2,
  bodyHtml: `<p>${summary}</p><p>This is a sample post. Write your own in Dashboard > Blog.</p>`,
}));

/** Demo data for `?showcase=1`: the approved design's menu and products. */
export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "LUCINTRIC",
  categories: [
    { name: "Tops", image: file("fold-crop") },
    { name: "Bottoms", image: file("cycle-short") },
    { name: "Matching Sets", image: file("studio-set") },
    { name: "Accessories", image: file("crew-socks") },
  ],
  products: items.map((item) => ({
    name: item.name,
    price: item.price,
    image: file(item.photos[0]),
    gallery: item.photos.slice(1).map(file),
    description: item.description ?? "A sample product description. Yours comes from Dashboard > Products.",
    extra: {
      ...options(item.slug, item.price, item.groups, "S"),
      category_id: `showcase-cat-${item.category}`,
      card_image: file(item.card),
      ...(item.range ? { range_image: file(item.range) } : {}),
      ...(item.bag ? { bag_image: file(item.bag) } : {}),
      custom_content: { swatches: HEX, ...item.content },
      ...item.extra,
    },
  })),
  posts,
  demoPages: {
    about: [
      {
        id: "demo-story",
        type: "image_text",
        heading: "Activewear redefined",
        content: "Lucintric makes studio clothing with clean lines and considered fits.",
        image_url: `${IMG}/editorial.webp`,
        image_alt: "Two women in studio layers walking down a stone hall",
        image_position: "left",
        ctaLabel: "Shop the collection",
        ctaLink: all,
      },
    ],
    contact: [{ id: "demo-contact", type: "contact_form", form_heading: "Get in touch." }],
  },
  socialLinks: { instagram: "https://www.instagram.com/" },
  headerPages: [
    { title: "Home", slug: "", href: "/" },
    { title: "About", slug: "about" },
    {
      title: "Shop",
      slug: "",
      href: all,
      children: ["New In", "Tops", "Bottoms", "Matching Sets", "Accessories", "View All"].map((title) => ({ title, slug: "", href: all })),
    },
    { title: "Contact", slug: "contact" },
  ],
};
