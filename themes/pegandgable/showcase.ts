import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/pegandgable";
const all = "/collections/all";

type Size = [name: string, price: number, was?: number];
type Finish = [name: string, colour: string, photo: string];

/** Finish and size options, so cards show the finish dots and the product page its choices. */
function options(key: string, finishName: string, finishes: Finish[], sizeName: string, sizes: Size[]) {
  const finishValues = finishes.map(([value], i) => ({ id: `ov-${key}-f${i}`, value }));
  const sizeValues = sizes.map(([value], i) => ({ id: `ov-${key}-s${i}`, value }));
  const groups = [
    ...(finishes.length ? [{ id: `og-${key}-finish`, name: finishName, position: 0, product_option_values: finishValues }] : []),
    { id: `og-${key}-size`, name: sizeName, position: 1, product_option_values: sizeValues },
  ];
  const option = (group: string, value: { id: string; value: string }) => ({
    option_value_id: value.id,
    product_option_values: { ...value, option_group_id: `og-${key}-${group}` },
  });
  return {
    product_option_groups: groups,
    product_variants: (finishes.length ? finishValues : [null]).flatMap((finish, f) =>
      sizeValues.map((size, s) => ({
        id: `var-${key}-${f}-${s}`,
        sku: `DEMO-${key}-${f}-${s}`,
        price: sizes[s][1],
        compare_at_price: sizes[s][2] ?? null,
        stock: 5,
        active: true,
        is_default: f === 0 && s === 0,
        image_url: finish ? `${IMG}/${finishes[f][2]}.webp` : null,
        product_variant_options: [...(finish ? [option("finish", finish)] : []), option("size", size)],
      }))
    ),
    custom_content: { swatches: Object.fromEntries(finishes.map(([name, colour]) => [name, colour])) },
  };
}

interface Item {
  name: string;
  line: string;
  photo: string;
  isNew?: boolean;
  description: string;
  sizes: Size[];
  sizeName: string;
  finishName?: string;
  finishes?: Finish[];
}

// The order matters: the photo's sample labels point at the first and third product.
const items: Item[] = [
  {
    name: "Double Coat Hook",
    line: "Fittings",
    photo: "brass-hooks",
    isNew: true,
    description: "A compact double hook for everyday coats and bags. Surface-mounted with matching screws.",
    finishName: "Finish",
    finishes: [
      ["Aged brass", "#a87238", "hooks-aged-brass"], // pc-allow: product finish for a sample dot, not a theme colour
      ["Matte black", "#272b29", "hooks-matte-black"], // pc-allow: product finish for a sample dot, not a theme colour
    ],
    sizeName: "Pack size",
    sizes: [["Pair", 16], ["Pack of four", 30]],
  },
  {
    name: "Pine No. 04 Paint",
    line: "Paint & finishes",
    photo: "pine-paint",
    description: "Pine green eggshell for prepared interior woodwork.",
    finishName: "Colour",
    finishes: [
      ["Pine green", "#3a5038", "pine-paint"], // pc-allow: paint colour for a sample dot, not a theme colour
      ["Stone white", "#e6ddcc", "pine-paint"], // pc-allow: paint colour for a sample dot, not a theme colour
    ],
    sizeName: "Tin size",
    sizes: [["1 litre", 24, 29], ["2.5 litres", 48, 56]],
  },
  {
    name: "Canvas Tool Tote",
    line: "Tools",
    photo: "canvas-tool-tote",
    description: "A sturdy canvas tote with outside pockets for hand tools.",
    sizeName: "Size",
    sizes: [["One size", 24]],
  },
  {
    name: "Natural Bristle Brush",
    line: "Tools",
    photo: "natural-paint-brush",
    description: "A flat brush with a beech handle for paint and oil finishes.",
    sizeName: "Width",
    sizes: [["50 mm", 9]],
  },
  {
    name: "Solid Oak Peg Rail",
    line: "Homeware",
    photo: "oak-peg-rail",
    description: "Six turned pegs on a solid oak rail, for coats, bags and hats.",
    finishName: "Finish",
    finishes: [["Oiled oak", "#b08858", "oak-peg-rail"]], // pc-allow: product finish for a sample dot, not a theme colour
    sizeName: "Length",
    sizes: [["600 mm", 36]],
  },
];

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const posts = [
  {
    slug: "choosing-hooks-for-a-hallway",
    title: "Choosing hooks for a hallway",
    category: "Guide",
    day: "2026-12-08",
    photo: "brass-hook-guide",
    alt: "Brass coat hooks laid out on a bench",
    summary: "Start with what you want to hang, then look at the wall.",
    parts: [
      ["List what needs a place", "Coats, bags and keys ask different things of a hook. Decide where each belongs before you choose a style."],
      ["Measure the space", "Check the width of the wall and the space that coats will need. Keep nearby doors and cupboards in mind."],
      ["Choose a finish", "Compare a small brass sample with your paint colour and any existing knobs or handles. Consider the care instructions when choosing a finish."],
    ],
  },
  {
    slug: "picking-a-finish-for-busy-woodwork",
    title: "Picking a finish for busy woodwork",
    category: "Advice",
    day: "2026-11-25",
    photo: "pine-finish-guide",
    alt: "A green paint sample on wood",
    summary: "Compare colour and care before you buy.",
    parts: [
      ["Look at it in your light", "Brush a sample onto card and move it around the room. Morning and evening light can change a green a great deal."],
      ["Think about wear", "Doors, skirting and benches take knocks. Eggshell is a practical middle ground that wipes clean."],
      ["Prepare first", "Clean, sand lightly and prime bare timber before the first coat."],
    ],
  },
  {
    slug: "fitting-a-peg-rail",
    title: "Fitting a peg rail",
    category: "Care",
    day: "2026-11-10",
    photo: "peg-rail-care",
    alt: "An oak peg rail being fixed to a wall",
    summary: "Check the wall and choose suitable fixings before you start.",
    parts: [
      ["Check the wall", "Find out what the wall is made of and keep clear of hidden pipes and cables."],
      ["Mark a level line", "Hold the rail at the height you want, mark both screw holes and check them with a level."],
      ["Fix and test", "Use fixings rated for the load you expect, then test the rail before hanging heavy coats."],
    ],
  },
].map((post, i) => ({
  id: `demo-${post.slug}`,
  title: post.title,
  slug: post.slug,
  summary: post.summary,
  coverUrl: `${IMG}/${post.photo}.webp`,
  coverAlt: post.alt,
  category: { id: `demo-${slug(post.category)}`, slug: slug(post.category), name: post.category },
  authorName: "",
  publishedAt: `${post.day}T09:00:00.000Z`,
  readingMinutes: 3,
  // The first article is the one shown on the preview's post page.
  ...(i === 0 ? { pageCoverUrl: `${IMG}/installed-hook.webp` } : {}),
  bodyHtml: post.parts.map(([heading, body]) => `<h2>${heading}</h2><p>${body}</p>`).join(""),
}));

/** Demo data for `?showcase=1`: the sample shop. */
export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "Peg & Gable",
  posts,
  demoPages: {
    about: [
      {
        id: "demo-story",
        type: "image_text",
        heading: "Goods with a job to do",
        content: "Peg & Gable brings together practical fittings, usable tools and finishes with a bit of character.",
        image_url: "",
      },
      {
        id: "demo-story-detail",
        type: "image_text",
        eyebrow: "",
        heading: "The detail makes the room",
        content: "From a door hook to a fresh coat of paint, we choose things that have a place in everyday rooms.",
        image_url: `${IMG}/workbench.webp`,
        image_alt: "A workbench with brass fittings and hand tools",
        image_position: "left",
        ctaLabel: "Shop the collection",
        ctaLink: all,
      },
    ],
    contact: [{ id: "demo-contact", type: "contact_form", form_heading: "Get in touch" }],
    help: [
      {
        id: "demo-help",
        type: "text",
        heading: "Help",
        content:
          "Sample shop policies. Replace these with your own.\n\nDelivery: choices and prices are shown in your cart.\n\nReturns: return unused items within 30 days. Tinted paint cannot be returned unless faulty.\n\nPrivacy: we use your details only to handle your order and answer your messages.",
      },
    ],
  },
  products: items.map((item) => ({
    name: item.name,
    price: item.sizes[0][1],
    ...(item.sizes[0][2] ? { compareAtPrice: item.sizes[0][2] } : {}),
    image: `${IMG}/${item.photo}.webp`,
    description: item.description,
    extra: {
      ...options(item.photo, item.finishName ?? "", item.finishes ?? [], item.sizeName, item.sizes),
      new_arrival: Boolean(item.isNew),
      categories: { id: `demo-${slug(item.line)}`, name: item.line, slug: slug(item.line) },
    },
  })),
  socialLinks: { instagram: "https://www.instagram.com/" },
  sections: {
    split_hero: {
      spotProducts: ["showcase-prod-1", "showcase-prod-3"],
    },
  },
  headerPages: [
    {
      title: "Shop",
      slug: "",
      href: all,
      children: [
        { title: "Paint & finishes", slug: "", href: all },
        { title: "Tools & fittings", slug: "", href: all },
        { title: "Homeware", slug: "", href: all },
      ],
    },
    { title: "Projects", slug: "", href: "/#projects" },
    { title: "Our story", slug: "about" },
    { title: "Blog", slug: "", href: "/blog" },
    { title: "Contact", slug: "contact" },
  ],
};
