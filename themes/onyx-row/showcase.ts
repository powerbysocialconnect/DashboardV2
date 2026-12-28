import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/onyx-row";
const LENGTHS = ["14 in", "16 in", "18 in", "20 in", "22 in", "24 in", "26 in", "28 in", "30 in"];
const TEXTURES = ["Straight", "Body wave", "Deep curl"];
const BUNDLES = ["1", "2", "3"];

/** Texture, length and bundle choices; the chosen set shown first costs exactly the card's price. */
function choices(code: string, price: number, texture: string, length: string, stock: number) {
  const group = (key: string, name: string, position: number, values: string[]) => ({
    id: `ox-${code}-${key}`,
    name,
    position,
    product_option_values: values.map((value, i) => ({ id: `ox-${code}-${key}-${i}`, value, position: i })),
  });
  const start = LENGTHS.indexOf(length);
  return {
    product_option_groups: [
      group("texture", "Texture", 0, TEXTURES),
      group("length", "Length", 1, LENGTHS),
      group("bundles", "Number of bundles", 2, BUNDLES),
    ],
    product_variants: TEXTURES.flatMap((t, ti) =>
      LENGTHS.flatMap((l, li) =>
        BUNDLES.map((n, ni) => ({
          id: `ox-${code}-${ti}-${li}-${ni}`,
          price: (price + (li - start) * 4) * Number(n),
          stock,
          is_active: true,
          is_default: t === texture && l === length && n === "1",
          product_variant_options: [
            { option_value_id: `ox-${code}-texture-${ti}` },
            { option_value_id: `ox-${code}-length-${li}` },
            { option_value_id: `ox-${code}-bundles-${ni}` },
          ],
        }))
      )
    ),
  };
}

const hair = (
  code: string,
  name: string,
  price: number,
  file: string,
  detail: string,
  description: string,
  texture: string,
  length: string,
  stock = 8
) => ({
  name,
  price,
  image: `${IMG}/${file}.webp`,
  gallery: [`${IMG}/gallery-installed.webp`, `${IMG}/${detail}.webp`],
  description,
  extra: { ...(stock ? {} : { stock }), ...choices(code, price, texture, length, stock) },
});

const post = (slug: string, title: string, summary: string, file: string, day: number, body: string[]) => ({
  id: slug,
  slug,
  title,
  summary,
  coverUrl: `${IMG}/${file}.webp`,
  coverAlt: "",
  category: null,
  authorName: "Onyx Row",
  publishedAt: `2026-12-${day}T10:00:00.000Z`,
  readingMinutes: 3,
  bodyHtml: body.map((line) => `<p>${line}</p>`).join(""),
});

/** Sample shop for Onyx Row (theme picker screenshot and fresh-store preview). */
export const showcase: ThemeShowcase = {
  storeName: "Onyx Row",
  byDefault: true,
  headerPages: [
    { id: "ox-nav-home", title: "Home", slug: "", href: "/" },
    { id: "ox-nav-shop", title: "Shop", slug: "collections/all", href: "/collections/all" },
    { id: "ox-nav-contact", title: "Contact", slug: "contact", href: "/contact" },
  ],
  // The pages every new store starts with; the phone menu lists the ones the menu above leaves out.
  footerPages: [
    { id: "ox-foot-delivery", title: "Delivery", slug: "delivery" },
    { id: "ox-foot-returns", title: "Return Policy", slug: "return-policy" },
    { id: "ox-foot-contact", title: "Contact", slug: "contact" },
    { id: "ox-foot-about", title: "About", slug: "about" },
  ],
  products: [
    hair("ss", "Silk Straight 24-inch", 68, "silk-straight", "detail-weft", "A sleek, natural-black finish with movement from root to tip.", "Straight", "24 in"),
    hair("bw", "Body Wave Set", 124, "body-wave", "detail-finish", "Soft body wave with a full, bouncy finish.", "Body wave", "20 in"),
    hair("dc", "Deep Curl Set", 132, "deep-curl", "detail-weft", "Deep curl texture with volume from root to tip.", "Deep curl", "22 in", 0),
    hair("st", "Straight Bundle Set", 118, "straight-set", "detail-finish", "A straight, smooth set for a clean, sleek look.", "Straight", "24 in"),
    { name: "Edge Styling Brush", price: 9, image: `${IMG}/edge-brush.webp`, description: "A small brush for smoothing the edges." },
  ],
  posts: [
    post("caring-for-straight-hair", "Caring for straight hair", "A sample post. Replace it with your own care tips.", "detail-finish", 18, [
      "This is a sample post. Use it to explain how to look after the hair you sell.",
      "Write about washing, drying and brushing in short steps, so buyers can follow them at home.",
    ]),
    post("choosing-a-length", "Choosing a length", "A sample post. Explain how your lengths are measured.", "gallery-installed", 12, [
      "This is a sample post. Use it to show how your lengths are measured.",
      "Add a photo of each length on a person, so buyers can see where it falls.",
    ]),
    post("storing-your-bundles", "Storing your bundles", "A sample post. Say how to keep hair brushed between wears.", "detail-weft", 6, [
      "This is a sample post. Use it to say how to store hair between wears.",
      "Mention the bag or box you send it in, and how to keep it free of tangles.",
    ]),
  ],
};
