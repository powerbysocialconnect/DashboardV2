/**
 * Sample fixture data for previewing Lacelle (/theme-preview/lacelle).
 * Uses real Supabase variant shapes (`product_option_groups`, `product_variants`,
 * `product_variant_options`) so option pickers, pricing and sold-out states match live stores.
 */
import type { ThemeShowcase } from "@/lib/themes/showcase";

const img = (file: string) => `/themes/lacelle/img/${file}`;

const LENGTHS = ["14 in", "16 in", "18 in", "20 in", "22 in", "24 in", "26 in", "28 in", "30 in"];
const TEXTURES = ["Straight", "Body wave", "Deep curl"];
const BUNDLES = ["1", "2", "3"];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function buildSilkStraightProductData() {
  const gTexture = {
    id: "ss-g-texture",
    name: "Texture",
    position: 0,
    product_option_values: TEXTURES.map((value, i) => ({ id: `ss-tex-${slug(value)}`, value, position: i })),
  };
  const gLength = {
    id: "ss-g-length",
    name: "Length",
    position: 1,
    product_option_values: LENGTHS.map((value, i) => ({ id: `ss-len-${slug(value)}`, value, position: i })),
  };
  const gBundles = {
    id: "ss-g-bundles",
    name: "Number of bundles",
    position: 2,
    product_option_values: BUNDLES.map((value, i) => ({ id: `ss-bun-${value}`, value, position: i })),
  };

  const product_variants: any[] = [];
  for (const texture of TEXTURES) {
    for (let li = 0; li < LENGTHS.length; li++) {
      const length = LENGTHS[li];
      for (const b of BUNDLES) {
        // Price matches demo: £68 for 1 bundle at 24 in (index 5)
        const lengthDelta = (li - 5) * 4;
        const textureDelta = texture === "Straight" ? 0 : texture === "Body wave" ? 4 : 6;
        const unit = Math.max(48, 68 + lengthDelta + textureDelta);
        const price = unit * Number(b);
        product_variants.push({
          id: `ss-${slug(texture)}-${slug(length)}-${b}`,
          price,
          stock: 8,
          is_active: true,
          // The option set shown first, so cards, search and the product page agree on the price.
          is_default: texture === "Straight" && length === "24 in" && b === "1",
          product_variant_options: [
            { option_value_id: `ss-tex-${slug(texture)}` },
            { option_value_id: `ss-len-${slug(length)}` },
            { option_value_id: `ss-bun-${b}` },
          ],
        });
      }
    }
  }

  return {
    product_option_groups: [gTexture, gLength, gBundles],
    product_variants,
  };
}

function buildLengthProductData(prefix: string, basePrice: number, texture: string, soldOutLengths: string[] = []) {
  const gTexture = {
    id: `${prefix}-g-texture`,
    name: "Texture",
    position: 0,
    product_option_values: [{ id: `${prefix}-tex-${slug(texture)}`, value: texture, position: 0 }],
  };
  const gLength = {
    id: `${prefix}-g-length`,
    name: "Length",
    position: 1,
    product_option_values: LENGTHS.map((value, i) => ({ id: `${prefix}-len-${slug(value)}`, value, position: i })),
  };
  const product_variants = LENGTHS.map((length, i) => ({
    id: `${prefix}-${slug(length)}`,
    price: basePrice + i * 10,
    stock: soldOutLengths.includes(length) ? 0 : 8,
    is_active: true,
    is_default: length === "18 in",
    product_variant_options: [
      { option_value_id: `${prefix}-tex-${slug(texture)}` },
      { option_value_id: `${prefix}-len-${slug(length)}` },
    ],
  }));
  return {
    product_option_groups: [gTexture, gLength],
    product_variants,
  };
}

export const showcase: ThemeShowcase = {
  storeName: "lacelle",
  byDefault: true,
  headerPages: [
    { id: "lc-nav-home", title: "Home", slug: "", href: "/" },
    { id: "lc-nav-shop", title: "Shop", slug: "collections/all", href: "/collections/all" },
    { id: "lc-nav-contact", title: "Contact", slug: "contact", href: "/contact" },
  ],
  categories: [
    { name: "Bundles", image: img("category-bundles-478.webp") },
    { name: "Wigs", image: img("category-wigs-478.webp") },
    { name: "Accessories", image: img("product-satin-pouch-640.webp") },
  ],
  products: [
    {
      name: "Silk Straight 24-inch",
      price: 68,
      image: img("product-silk-straight-508.webp"),
      gallery: [img("gallery-installed-478.webp")],
      description: "A sleek, natural-black finish with movement from root to tip.",
      extra: {
        handle: "silk-straight",
        defaultOptions: {
          Texture: "Straight",
          Length: "24 in",
          "Number of bundles": "1",
        },
        ...buildSilkStraightProductData(),
      },
    },
    {
      name: "Body Wave Set",
      price: 124,
      image: img("product-body-wave-508.webp"),
      gallery: [img("phone-waves-508.webp")],
      description: "A body wave set with soft, defined waves.",
      extra: {
        handle: "body-wave-set",
        ...buildLengthProductData("bw", 104, "Body wave"),
      },
    },
    {
      name: "Deep Curl Set",
      price: 132,
      image: img("product-deep-curl-508.webp"),
      gallery: [img("category-all-hair-478.webp")],
      description: "A deep curl set with full, springy curls.",
      extra: {
        handle: "deep-curl-set",
        stock: 0,
        ...buildLengthProductData("dc", 112, "Deep curl", LENGTHS),
      },
    },
    {
      name: "Straight Bundle Set",
      price: 118,
      image: img("product-straight-set-508.webp"),
      gallery: [img("phone-straight-508.webp")],
      description: "A straight bundle set with a smooth, polished finish.",
      extra: {
        handle: "straight-set",
        ...buildLengthProductData("st", 98, "Straight"),
      },
    },
    {
      name: "Satin Storage Pouch",
      price: 12,
      image: img("product-satin-pouch-640.webp"),
      description: "A soft pink satin drawstring pouch for storing your hair.",
      extra: {
        handle: "satin-pouch",
        stock: 25,
      },
    },
  ],
  posts: [
    {
      id: "lacelle-post-1",
      title: "Choosing your length",
      slug: "choosing-your-length",
      summary: "How straight, wavy and curly lengths sit differently once worn.",
      coverUrl: img("banner-left-478.webp"),
      coverAlt: "Model with a sleek, layered black bob, looking to the side",
      category: { id: "lc-cat-guides", name: "Guides", slug: "guides" },
      authorName: "Studio",
      publishedAt: "2026-12-10T10:00:00.000Z",
      readingMinutes: 2,
      bodyHtml:
        "<p>Lengths are measured from root to tip with the hair held straight. Curlier textures draw up when worn, so choosing one step longer gives a softer, fuller drop.</p><p>Always compare notes with your stylist before picking a set for a new install.</p>",
    } as any,
    {
      id: "lacelle-post-2",
      title: "Storing your bundles",
      slug: "storing-your-bundles",
      summary: "Simple habits that help hair keep its shape between wears.",
      coverUrl: img("product-satin-pouch-640.webp"),
      coverAlt: "Pink satin drawstring pouch on a pale lilac backdrop",
      category: { id: "lc-cat-care", name: "Care", slug: "care" },
      authorName: "Studio",
      publishedAt: "2026-12-04T10:00:00.000Z",
      readingMinutes: 2,
      bodyHtml:
        "<p>Detangle gently from the ends upwards before putting bundles away. Keep hair somewhere cool, dry and out of direct sunlight.</p>",
    } as any,
    {
      id: "lacelle-post-3",
      title: "Inside the studio",
      slug: "inside-the-studio",
      summary: "A look at the tones, finishes and light behind our visual edit.",
      coverUrl: img("phone-waves-508.webp"),
      coverAlt: "Model with long, loose black waves, three-quarter view",
      category: { id: "lc-cat-notes", name: "Notes", slug: "notes" },
      authorName: "Studio",
      publishedAt: "2026-11-28T10:00:00.000Z",
      readingMinutes: 1,
      bodyHtml:
        "<p>We kept the backdrop quiet so texture, shine and movement stay in focus across every frame.</p>",
    } as any,
  ],
};

export default showcase;
