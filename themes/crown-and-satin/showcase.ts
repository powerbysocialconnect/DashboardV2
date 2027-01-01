import type { ThemeShowcase } from "@/lib/themes/showcase";

/** The demo store: the four products, three categories and menu of the approved design. */
const IMG = "/themes/crown-and-satin";

type Item = { image: string; name: string; price: number; category: number; description: string; bullets: string[] };

const items: Item[] = [
  {
    image: "chestnut",
    name: "Chestnut Straight Lace Front Wig",
    price: 175,
    category: 1,
    description: "Our signature lace front wig offers a natural-looking hairline crafted from human hair. Available in versatile lengths and textures, it styles smoothly whether you prefer sleek straight strands or soft waves.",
    bullets: ["Hair type: Human hair", "Lengths: 16 to 24 inches", "Textures: Straight, body wave, curly", "Colour: Rich chestnut (custom toning friendly)", "Cap: Breathable lace front with adjustable straps and combs"],
  },
  {
    image: "jet",
    name: "Jet Straight Clip-In Extensions",
    price: 150,
    category: 2,
    description: "Add instant length and balanced fullness in minutes with our seamless clip-in extensions. Lightweight weft construction sits flat against the scalp for a discreet, comfortable blend all day.",
    bullets: ["Hair type: Human hair", "Lengths: 16 to 22 inches", "Texture: Sleek straight", "Colour: Natural jet black", "Attachment: Silicone-lined snap clips sewn firmly onto each weft"],
  },
  {
    image: "curly",
    name: "Kinky Curly Full Lace Wig",
    price: 175,
    category: 1,
    description: "Designed for defined, springy volume, our full lace kinky curly wig moves naturally from crown to ends. Full lace ventilation lets you part freely and style high or low with ease.",
    bullets: ["Hair type: Human hair", "Lengths: 14 to 22 inches", "Texture: Defined kinky curly", "Colour: Natural off-black", "Cap: Full lace with adjustable rear band and inner combs"],
  },
  {
    image: "wave",
    name: "Champagne Body Wave Bundles",
    price: 150,
    category: 2,
    description: "Soft, flowing S-waves crafted with double-machine-wefted seams for soft movement. Ideal for sew-ins, custom units, or subtle added volume through the mid-lengths and ends.",
    bullets: ["Hair type: Human hair", "Lengths: 16 to 24 inches", "Texture: Soft body wave", "Colour: Champagne blonde", "Weft: Double-stitched flat weft"],
  },
];

/** A plain page of headings and words, editable in Dashboard > Pages. */
const demoPage = (id: string, blocks: Array<[string, string]>) =>
  blocks.map(([heading, content], i) => ({ id: `${id}-${i}`, type: "rich_text", heading, content }));

const link = (title: string, href: string) => ({ title, slug: "", href });

export const showcase: ThemeShowcase = {
  byDefault: true,
  storeName: "Crown & Satin",
  categories: [
    { name: "Wigs", image: `${IMG}/tile-wigs.webp` },
    { name: "Hair Extensions", image: `${IMG}/tile-extensions.webp` },
    { name: "Accessories", image: `${IMG}/tile-accessories.webp` },
  ],
  products: items.map((item) => ({
    name: item.name,
    price: item.price,
    image: `${IMG}/${item.image}-1.webp`,
    gallery: [`${IMG}/${item.image}-2.webp`, `${IMG}/${item.image}-3.webp`],
    description: item.description,
    extra: {
      category_id: `showcase-cat-${item.category}`,
      custom_content: { tabs: { details: { bullets: item.bullets } } },
    },
  })),
  // The owner's own links replace these in Dashboard > Settings.
  socialLinks: {
    youtube: "https://www.youtube.com/",
    tiktok: "https://www.tiktok.com/",
    x: "https://x.com/",
    pinterest: "https://www.pinterest.com/",
    instagram: "https://www.instagram.com/",
  },
  // Sample pages the owner rewrites. They promise nothing about money off, delivery or returns.
  demoPages: {
    about: demoPage("demo-about", [
      ["Our story", "We offer a curated selection of wigs, extensions and hairpieces designed to complement your natural beauty."],
      ["Find your texture", "Explore straight, wavy and curly profiles and choose the length that suits your style."],
    ]),
    contact: [{ id: "demo-contact", type: "contact_form", form_heading: "CONTACT US" }],
    faq: demoPage("demo-faq", [
      ["How do I care for my hair piece?", "Wash gently in lukewarm water with sulphate-free shampoo, detangle from ends to roots and let it dry on a stand."],
      ["Can I use heat on it?", "Use a heat protectant and keep tools on a low to medium setting."],
      ["How long does delivery take?", "Delivery options and costs are shown at checkout."],
    ]),
    "shipping-and-returns": demoPage("demo-shipping", [
      ["Shipping", "Delivery options and costs are shown at checkout before you pay."],
      ["Returns", "Get in touch with any question about a return."],
    ]),
  },
  headerPages: [
    link("Home", "/"),
    {
      ...link("Shop", "/collections/all"),
      children: [
        link("Shop All", "/collections/all"),
        link("Lace Front Wigs", "/product/chestnut-straight-lace-front-wig-1"),
        link("Clip-In Extensions", "/product/jet-straight-clip-in-extensions-2"),
        link("Kinky Curly Wigs", "/product/kinky-curly-full-lace-wig-3"),
        link("Body Wave Bundles", "/product/champagne-body-wave-bundles-4"),
      ],
    },
    link("FAQs", "/faq"),
    link("About", "/about"),
    link("Blog", "/blog"),
    link("Contact", "/contact"),
  ],
};
