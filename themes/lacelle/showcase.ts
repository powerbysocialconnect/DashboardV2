/**
 * Sample fixture data for previewing Lacelle (/theme-preview/lacelle).
 * Includes real variants (Texture + Length + Number of bundles), one sold-out product,
 * one sold-out length on Silk Straight, and sample journal posts for ?page=blog and ?page=post.
 */
import type { ThemeShowcase } from "@/lib/themes/showcase";

const img = (file: string) => `/themes/lacelle/img/${file}`;

const LENGTHS = ["14 in", "16 in", "18 in", "20 in", "22 in", "24 in", "26 in", "28 in", "30 in"];

const makeSilkStraightVariants = () => {
  const textures = ["Straight", "Body wave", "Deep curl"];
  const bundles = [1, 2, 3];
  const variants: Array<{
    id: string;
    price: number;
    stock: number;
    options: Record<string, string>;
  }> = [];
  for (const texture of textures) {
    for (let li = 0; li < LENGTHS.length; li++) {
      const length = LENGTHS[li];
      for (const b of bundles) {
        // Price matches demo: £68 for 1 bundle at 24 in (index 5)
        const lengthDelta = (li - 5) * 4;
        const textureDelta = texture === "Straight" ? 0 : texture === "Body wave" ? 4 : 6;
        const unit = Math.max(48, 68 + lengthDelta + textureDelta);
        const price = unit * b;
        const soldOut = length === "30 in";
        variants.push({
          id: `ss-${texture.toLowerCase().replace(/\s+/g, "-")}-${li}-${b}`,
          price,
          stock: soldOut ? 0 : 8,
          options: {
            Texture: texture,
            Length: length,
            "Number of bundles": String(b),
          },
        });
      }
    }
  }
  return variants;
};

const makeLengthVariants = (prefix: string, basePrice: number, texture: string, soldOutLengths: string[] = []) =>
  LENGTHS.map((length, i) => ({
    id: `${prefix}-${i}`,
    price: basePrice + i * 10,
    stock: soldOutLengths.includes(length) ? 0 : 8,
    options: { Texture: texture, Length: length },
  }));

export const showcase: ThemeShowcase = {
  storeName: "Lacelle",
  byDefault: true,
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
        variants: makeSilkStraightVariants(),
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
        variants: makeLengthVariants("bw", 104, "Body wave"),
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
        variants: makeLengthVariants("dc", 112, "Deep curl", LENGTHS),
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
        variants: makeLengthVariants("st", 98, "Straight"),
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
        variants: [],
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
