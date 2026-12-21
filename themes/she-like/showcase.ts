import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/she-like";

/** Garment colours for the sample product dots: the demo's own, not theme colours. */
const HEX: Record<string, string> = {
  "Baby pink": "#ED90AF", // pc-allow: garment colours for the sample product dots, not theme colours
  Midnight: "#101014", // pc-allow: garment colour
  Gold: "#B58A2B", // pc-allow: garment colour
  Raspberry: "#B0245C", // pc-allow: garment colour
  "Cherry red": "#AF1230", // pc-allow: garment colour
  Black: "#101014", // pc-allow: garment colour
  Lilac: "#AA92CE", // pc-allow: garment colour
  Silver: "#B9BCC4", // pc-allow: garment colour
  Blush: "#E9B7BE", // pc-allow: garment colour
  Fuchsia: "#ED2F89", // pc-allow: garment colour
  Cobalt: "#284C90", // pc-allow: garment colour
  Cloud: "#C9D3E6", // pc-allow: garment colour
  "Candy pink": "#F0A1C2", // pc-allow: garment colour
  Jet: "#1B1B22", // pc-allow: garment colour
  "Hot pink": "#ED2F89", // pc-allow: garment colour
};

const SIZES = ["UK 6", "UK 8", "UK 10", "UK 12", "UK 14", "UK 16"];

type Built = {
  product_option_groups: unknown[];
  product_variants: unknown[];
};

/** Colour and size options; one start variant; sold-out sizes get no stock. */
function options(key: string, price: number, was: number | null, colours: string[], startColour: string, startSize: string, soldOut: string[]): Built {
  const groups = [
    { id: `og-${key}-0`, name: "Colour", position: 0, values: colours },
    { id: `og-${key}-1`, name: "Size", position: 1, values: SIZES },
  ].map((g) => ({
    id: g.id,
    name: g.name,
    position: g.position,
    product_option_values: g.values.map((value, i) => ({ id: `ov-${key}-${g.position}-${i}`, value })),
  }));
  const combos = groups[0].product_option_values.flatMap((c) => groups[1].product_option_values.map((s) => [c, s] as const));
  return {
    product_option_groups: groups,
    product_variants: combos.map(([c, s], i) => ({
      id: `var-${key}-${i}`,
      sku: `DEMO-${key}-${i}`,
      price,
      compare_at_price: was,
      stock: soldOut.includes(s.value) ? 0 : 8,
      active: true,
      is_default: c.value === startColour && s.value === startSize,
      product_variant_options: [
        { option_value_id: c.id, product_option_values: { id: c.id, value: c.value, option_group_id: groups[0].id } },
        { option_value_id: s.id, product_option_values: { id: s.id, value: s.value, option_group_id: groups[1].id } },
      ],
    })),
  };
}

type Item = { slug: string; name: string; price: number; was?: number; colour: string; folder: string; fresh: boolean; size?: string };

/** The demo's 17 products, in the demo's order. */
const items: Item[] = [
  { slug: "baby-pink-track-set", name: "Baby Pink Track Set", price: 42, was: 60, colour: "Baby pink", folder: "matching-sets", fresh: false, size: "UK 12" },
  { slug: "midnight-rib-set", name: "Midnight Rib Set", price: 29, colour: "Midnight", folder: "matching-sets", fresh: true },
  { slug: "gold-rush-co-ord", name: "Gold Rush Co-ord", price: 49, colour: "Gold", folder: "matching-sets", fresh: true },
  { slug: "raspberry-velour-set", name: "Raspberry Velour Set", price: 45, colour: "Raspberry", folder: "matching-sets", fresh: true },
  { slug: "cherry-ruched-mini", name: "Cherry Ruched Mini", price: 21, was: 30, colour: "Cherry red", folder: "dresses", fresh: false },
  { slug: "midnight-cut-out-mini", name: "Midnight Cut-Out Mini", price: 28, colour: "Midnight", folder: "dresses", fresh: true },
  { slug: "silver-drape-mini", name: "Silver Drape Mini", price: 35, colour: "Silver", folder: "dresses", fresh: true },
  { slug: "blush-bodycon-mini", name: "Blush Bodycon Mini", price: 18, colour: "Blush", folder: "dresses", fresh: true },
  { slug: "fuchsia-gathered-mini", name: "Fuchsia Gathered Mini", price: 26, colour: "Fuchsia", folder: "dresses", fresh: false },
  { slug: "cobalt-flare-jean", name: "Cobalt Flare Jean", price: 32, colour: "Cobalt", folder: "denim", fresh: true },
  { slug: "cloud-wide-leg-jean", name: "Cloud Wide-Leg Jean", price: 30, colour: "Cloud", folder: "denim", fresh: true },
  { slug: "candy-pink-jean", name: "Candy Pink Jean", price: 32, colour: "Candy pink", folder: "denim", fresh: true },
  { slug: "jet-straight-jean", name: "Jet Straight Jean", price: 28, colour: "Jet", folder: "denim", fresh: false },
  { slug: "hot-pink-ruched-top", name: "Hot Pink Ruched Top", price: 21, colour: "Hot pink", folder: "going-out-tops", fresh: true },
  { slug: "silver-halter-top", name: "Silver Halter Top", price: 28, was: 40, colour: "Silver", folder: "going-out-tops", fresh: false },
  { slug: "lilac-one-shoulder-top", name: "Lilac One-Shoulder Top", price: 19, colour: "Lilac", folder: "going-out-tops", fresh: true },
  { slug: "black-square-neck-top", name: "Black Square-Neck Top", price: 22, colour: "Black", folder: "going-out-tops", fresh: true },
];

const catOf = (folder: string) => ({ "matching-sets": 1, dresses: 2, denim: 3, "going-out-tops": 4 })[folder] ?? 1;
const cherry = `${IMG}/product/cherry-ruched-mini`;

const demoPage = (id: string, heading: string, blocks: Array<[string, string]>) =>
  blocks.map(([title, text], i) => ({ id: `${id}-${i}`, type: "rich_text", heading: title, content: text }));

export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "She Like",
  categories: [
    { name: "Matching sets", image: `${IMG}/categories/matching-sets.jpg` },
    { name: "Dresses", image: `${IMG}/categories/dresses.jpg` },
    { name: "Jeans", image: `${IMG}/categories/denim.jpg` },
    { name: "Going-out tops", image: `${IMG}/categories/going-out-tops.jpg` },
  ],
  products: items.map((item) => {
    const isCherry = item.slug === "cherry-ruched-mini";
    const colours = isCherry ? ["Cherry red", "Black", "Lilac"] : [item.colour];
    return {
      name: item.name,
      price: item.price,
      ...(item.was ? { compareAtPrice: item.was } : {}),
      image: isCherry ? `${cherry}/front.jpg` : `${IMG}/collections/${item.folder}/${item.slug}.jpg`,
      gallery: isCherry ? ["side", "back", "ruching", "staircase"].map((n) => `${cherry}/${n}.jpg`) : [],
      description: isCherry ? "A ruched long-sleeve mini with a wide neckline." : "A sample product description. Yours comes from Dashboard > Products.",
      extra: {
        ...options(item.slug, item.price, item.was ?? null, colours, item.colour, item.size ?? "UK 10", isCherry ? ["UK 14"] : []),
        category_id: `showcase-cat-${catOf(item.folder)}`,
        card_image: `${IMG}/collections/${item.folder}/${item.slug}.jpg`,
        ...(isCherry ? { bag_image: `${cherry}/staircase.jpg` } : {}),
        ...(item.fresh ? { new_arrival: true } : {}),
        custom_content: {
          swatches: HEX,
          ...(isCherry
            ? {
                related: { mode: "manual", ids: ["showcase-prod-15", "showcase-prod-10", "showcase-prod-11", "showcase-prod-17"] },
                tabs: {
                  details: { intro: "A ruched long-sleeve mini with a wide neckline." },
                  materials: "Stretch jersey. Machine wash cold, inside out. Do not tumble dry.",
                  shipping_returns: "Standard delivery 3 to 5 working days. Express 1 to 2 working days. Free returns within 14 days.",
                },
              }
            : {}),
        },
      },
    };
  }),
  sections: {
    announcement_bar: { linkUrl: "/collections/matching-sets" },
    shelike_hero: { buttonLink: "/collections/matching-sets" },
    collection_1: { source: "category", categoryId: "showcase-cat-1" },
    collection_2: { source: "category", categoryId: "showcase-cat-2" },
    collection_3: { source: "category", categoryId: "showcase-cat-3" },
    collection_4: { source: "category", categoryId: "showcase-cat-4" },
    promo_1: { buttonLink: "/collections/dresses" },
    shelike_categories: {
      tiles: [
        { categoryId: "showcase-cat-1", title: "Matching sets & loungewear" },
        { categoryId: "showcase-cat-2", title: "Dresses" },
        { categoryId: "showcase-cat-3", title: "Jeans" },
        { categoryId: "showcase-cat-4", title: "Going-out tops" },
      ],
    },
    product_page: { similarLink: "/collections/dresses" },
    cart_words: { sampleProductIds: ["showcase-prod-5", "showcase-prod-1"] },
    footer: {
      col1Links: [
        { label: "Matching sets & loungewear", link: "/collections/matching-sets" },
        { label: "Dresses", link: "/collections/dresses" },
        { label: "Jeans", link: "/collections/jeans" },
        { label: "Going-out tops", link: "/collections/going-out-tops" },
      ],
      col2Links: [
        { label: "FAQ", link: "/faq" },
        { label: "Delivery & returns", link: "/shipping-and-returns" },
        { label: "Contact", link: "/contact" },
      ],
      col3Links: [
        { label: "About She Like", link: "/about" },
        { label: "Terms", link: "/terms" },
        { label: "Privacy Policy", link: "/privacy-policy" },
      ],
    },
  },
  demoPages: {
    faq: demoPage("demo-faq", "FAQ", [
      ["How long does delivery take?", "Standard delivery takes 3 to 5 working days. Express takes 1 to 2."],
      ["Can I return an order?", "Yes. Free returns within 14 days, items unworn with tags."],
      ["Is this a real store?", "No. This is a demo of the She Like theme for PixeoCommerce."],
    ]),
    contact: [{ id: "demo-contact", type: "contact_form", form_heading: "CONTACT" }],
    delivery: demoPage("demo-delivery", "Delivery and returns", [
      ["Delivery", "Standard £3.95 (free from £75), 3 to 5 working days. Express £6.95, 1 to 2 working days."],
      ["Returns", "Free returns within 14 days. Items must be unworn with tags."],
    ]),
    about: demoPage("demo-about", "Our story", [["She Like", "Fast fashion for big nights, matching sets and the group chat. This page is sample text for the demo."]]),
    terms: demoPage("demo-terms", "Terms", [["Demo terms", "Sample text. Your store's real terms go here."]]),
    privacy: demoPage("demo-privacy", "Privacy policy", [["Demo privacy policy", "Sample text. Your store's real privacy policy goes here."]]),
  },
  socialLinks: { instagram: "https://www.instagram.com/", tiktok: "https://www.tiktok.com/" },
  headerPages: [
    { title: "Home", slug: "", href: "/" },
    { title: "Shop all", slug: "", href: "/collections/all" },
    {
      title: "Collections",
      slug: "",
      href: "/collections/all",
      children: [
        { title: "Matching sets", slug: "", href: "/collections/matching-sets" },
        { title: "Dresses", slug: "", href: "/collections/dresses" },
        { title: "Jeans", slug: "", href: "/collections/jeans" },
        { title: "Going-out tops", slug: "", href: "/collections/going-out-tops" },
      ],
    },
    { title: "FAQ", slug: "faq" },
    { title: "Contact", slug: "contact" },
  ],
};
