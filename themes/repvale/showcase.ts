import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/repvale";
const SIZES = ["XS", "S", "M", "L", "XL"];

/** Size and colour options, so cards show colour dots and ask for a size before adding. */
function options(key: string, price: number, compareAt: number | null, colours: string[]) {
  const colourValues = colours.map((value, i) => ({ id: `ov-${key}-c${i}`, value }));
  const sizeValues = SIZES.map((value) => ({ id: `ov-${key}-${value}`, value }));
  return {
    product_option_groups: [
      { id: `og-${key}-colour`, name: "Colour", position: 0, product_option_values: colourValues },
      { id: `og-${key}-size`, name: "Size", position: 1, product_option_values: sizeValues },
    ],
    product_variants: colourValues.flatMap((colour, c) =>
      sizeValues.map((size, s) => ({
        id: `var-${key}-${c}-${s}`,
        sku: `DEMO-${key}-${c}-${size.value}`,
        price,
        compare_at_price: compareAt,
        stock: 5,
        active: true,
        is_default: c === 0 && s === 2,
        product_variant_options: [
          { option_value_id: colour.id, product_option_values: { ...colour, option_group_id: `og-${key}-colour` } },
          { option_value_id: size.id, product_option_values: { ...size, option_group_id: `og-${key}-size` } },
        ],
      }))
    ),
  };
}

const items: Array<{ slug: string; name: string; line: string; price: number; was?: number; isNew?: boolean; colours: string[] }> = [
  { slug: "studio-rib-tank", name: "Studio Rib Tank", line: "Studio Rib", price: 32, isNew: true, colours: ["Sage", "Ink"] },
  { slug: "form-legging", name: "Form 7/8 Legging", line: "Form", price: 52, colours: ["Ink", "Slate"] },
  { slug: "warm-up-half-zip", name: "Warm-up Half Zip", line: "Warm-up", price: 65, isNew: true, colours: ["Stone", "Chalk"] },
  { slug: "studio-short", name: "Studio Short", line: "Studio", price: 30, was: 38, colours: ["Slate", "Ink"] },
  { slug: "studio-flare", name: "Form Flare", line: "Form", price: 56, colours: ["Slate", "Ink"] },
  { slug: "interval-jacket", name: "Interval Jacket", line: "Warm-up", price: 72, colours: ["Stone", "Ink"] },
];

const all = "/collections/all";
const TANK_VIEWS = [`${IMG}/tank-back.webp`, `${IMG}/tank-rib.webp`, `${IMG}/tank-profile.webp`];

const posts = [
  { slug: "training-fit", title: "How to choose your training fit", category: "Fit guide", day: "2026-12-08", photo: "post-fit", alt: "Close view of a ribbed training top" },
  { slug: "warm-up-layers", title: "Layers for the warm-up", category: "Layering", day: "2026-11-25", photo: "post-layers", alt: "A zip jacket and leggings laid flat" },
  { slug: "kit-care", title: "How to care for training kit", category: "Kit care", day: "2026-11-10", photo: "post-care", alt: "Close view of a flat seam on fabric" },
].map((post) => ({
  id: `demo-${post.slug}`,
  title: post.title,
  slug: post.slug,
  summary: "",
  coverUrl: `${IMG}/${post.photo}.webp`,
  coverAlt: post.alt,
  category: { id: `demo-${post.slug}`, slug: post.slug, name: post.category },
  authorName: "",
  publishedAt: `${post.day}T09:00:00.000Z`,
  readingMinutes: 3,
  // The demo article, shown on the preview's post page.
  ...(post.slug === "training-fit"
    ? {
        pageCoverUrl: `${IMG}/post-body.webp`,
        bodyHtml:
          "<h2>Start with your measurements</h2><p>Measure around your bust and waist, then compare both numbers to the guide for that product.</p>" +
          "<h2>Read the fit notes</h2><p>A close-fitting rib tank wears differently from a warm-up half zip. Choose based on how you plan to use the piece.</p>" +
          "<h2>Think about your layers</h2><p>If you’re adding a layer over a training top, check how much room you want at the shoulder and around the arms.</p>",
      }
    : {}),
}));

/** Demo data for `?showcase=1`: the sample menu and six products. */
export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "REPVALE",
  posts,
  demoPages: {
    about: [
      {
        id: "demo-story",
        type: "image_text",
        heading: "Made for studio time",
        content: "Repvale makes clothing for training, warming up and getting on with your day.",
        image_url: `${IMG}/about.webp`,
        image_alt: "Training with dumbbells in a sunlit studio",
        image_position: "left",
        ctaLabel: "Shop the collection",
        ctaLink: "/collections/all",
      },
    ],
    contact: [{ id: "demo-contact", type: "contact_form", form_heading: "Get in touch" }],
  },
  products: items.map((item) => ({
    name: item.name,
    price: item.price,
    ...(item.was ? { compareAtPrice: item.was } : {}),
    image: `${IMG}/${item.slug}.webp`,
    // The tank has back, detail and side views; the others fall back to their packshot.
    gallery: item.slug === "studio-rib-tank" ? TANK_VIEWS : [`${IMG}/${item.slug}-flat.webp`],
    description:
      item.slug === "studio-rib-tank"
        ? "A close-fitting rib tank with a square neckline. Wear it for a studio session or as a base under a layer."
        : "A sample product description. Yours comes from Dashboard > Products.",
    extra: {
      ...options(item.slug, item.price, item.was ?? null, item.colours),
      new_arrival: Boolean(item.isNew),
      bag_image: `${IMG}/${item.slug}-flat.webp`,
      ...(item.slug === "studio-rib-tank" ? { product_categories: [{ categories: { name: "Training tops" } }] } : {}),
      categories: { id: `demo-${item.line}`, name: item.line, slug: item.line.toLowerCase().replace(/\s+/g, "-") },
    },
  })),
  socialLinks: { instagram: "https://www.instagram.com/", facebook: "https://www.facebook.com/" },
  sections: { header: { pinterestLink: "https://www.pinterest.com/" } },
  headerPages: [
    { title: "New in", slug: "", href: all },
    {
      title: "Shop",
      slug: "",
      href: all,
      children: [
        { title: "Studio collection", slug: "", href: all },
        { title: "Training tops", slug: "", href: all },
        { title: "Leggings & shorts", slug: "", href: all },
        { title: "Warm-up layers", slug: "", href: all },
      ],
    },
    { title: "Sale", slug: "", href: all },
    { title: "Our story", slug: "about" },
    { title: "Journal", slug: "", href: "/blog" },
  ],
};
