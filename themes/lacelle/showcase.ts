/**
 * Sample fixture data for previewing Lacelle (/theme-preview/lacelle).
 * Includes real variants (Texture + Length) and one sold-out product so every state can be tested.
 */
import type { ThemeShowcase } from "@/lib/themes/showcase";

const img = (file: string) => `/themes/lacelle/img/${file}`;

const makeLengthVariants = (prefix: string, basePrice: number, texture: string, soldOutLengths: string[] = []) =>
  ['14"', '16"', '18"', '20"', '22"', '24"', '26"', '28"', '30"'].map((length, i) => ({
    id: `${prefix}-${i}`,
    price: basePrice + i * 10,
    stock: soldOutLengths.includes(length) ? 0 : 8,
    options: { Texture: texture, Length: length },
  }));

export const showcase: ThemeShowcase = {
  storeName: "lacelle",
  byDefault: true,
  categories: [
    { name: "Bundles", image: img("category-bundles-478.webp") },
    { name: "Wigs", image: img("category-wigs-478.webp") },
    { name: "Accessories", image: img("product-satin-pouch-640.webp") },
  ],
  products: [
    {
      name: "Silk Straight 24-inch",
      price: 112,
      image: img("product-silk-straight-508.webp"),
      gallery: [img("phone-straight-508.webp")],
      description: "Smooth, sleek straight bundles with a natural sheen and soft movement.",
      extra: {
        handle: "silk-straight",
        variants: makeLengthVariants("ss", 92, "Straight", ['30"']),
      },
    },
    {
      name: "Body Wave Set",
      price: 124,
      image: img("product-body-wave-508.webp"),
      gallery: [img("phone-waves-508.webp")],
      description: "Three soft body wave bundles designed for effortless volume and shine.",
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
        variants: makeLengthVariants("dc", 112, "Deep curl", ['14"', '16"', '18"', '20"', '22"', '24"', '26"', '28"', '30"']),
      },
    },
    {
      name: "Straight Bundle Set",
      price: 118,
      image: img("product-straight-set-508.webp"),
      gallery: [img("gallery-installed-478.webp")],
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
};

export default showcase;
