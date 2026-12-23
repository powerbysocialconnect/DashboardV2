import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/onyx-row";
const hair = (name: string, price: number, file: string, detail: string, extra?: Record<string, unknown>) => ({
  name,
  price,
  image: `${IMG}/${file}.webp`,
  gallery: [`${IMG}/gallery-installed.webp`, `${IMG}/${detail}.webp`],
  ...(extra ? { extra } : {}),
});

/** Length choices for the first sample, with one sold out. */
function lengths(price: number) {
  const values = ["18-inch", "20-inch", "24-inch", "28-inch"].map((value, i) => ({ id: `ox-len-${i}`, value }));
  return {
    product_option_groups: [{ id: "ox-length", name: "Length", position: 0, product_option_values: values }],
    product_variants: values.map((v, i) => ({
      id: `ox-var-${i}`,
      sku: `OX-LEN-${i}`,
      price: price + (i - 2) * 8,
      compare_at_price: null,
      stock: i === 3 ? 0 : 6,
      active: true,
      is_default: i === 2,
      product_variant_options: [{ option_value_id: v.id, product_option_values: { ...v, option_group_id: "ox-length" } }],
    })),
  };
}

const post = (slug: string, title: string, summary: string, file: string, day: number) => ({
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
});

/** Sample shop for Onyx Row (theme picker screenshot and fresh-store preview). */
export const showcase: ThemeShowcase = {
  storeName: "Onyx Row",
  products: [
    hair("Silk Straight", 68, "silk-straight", "detail-weft", lengths(68)),
    hair("Body Wave Set", 124, "body-wave", "detail-finish"),
    hair("Deep Curl Set", 132, "deep-curl", "detail-weft", { stock: 0 }),
    hair("Straight Bundle Set", 118, "straight-set", "detail-finish"),
    { name: "Edge Styling Brush", price: 9, image: `${IMG}/edge-brush.webp` },
  ],
  posts: [
    post("caring-for-straight-hair", "Caring for straight hair", "A sample post. Replace it with your own care tips.", "detail-finish", 18),
    post("choosing-a-length", "Choosing a length", "A sample post. Explain how your lengths are measured.", "gallery-installed", 12),
    post("storing-your-bundles", "Storing your bundles", "A sample post. Say how to keep hair brushed between wears.", "detail-weft", 6),
  ],
};
