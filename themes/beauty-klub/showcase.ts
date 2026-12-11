import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/beauty-klub";

/**
 * Demo brand and photos for the picker screenshot and `?showcase=1` preview.
 * Products 1-16 fill the four home shelves (offsets 0/4/8/12), 17-20 the pairings.
 * One collection per product, so each card shows its product type like the demo.
 */
const items: Array<[string, string, number, string]> = [
  ["Barrier Repair Cream", "cream", 45, "sku-01"],
  ["Soft Reset Jelly Cleanser", "cleanser", 24, "sku-02"],
  ["Cloud Veil Face Mist", "mist", 22, "sku-03"],
  ["Peach Milk Toner", "toner", 26, "sku-04"],
  ["Bright Days Vitamin C", "serum", 34, "sku-05"],
  ["Tidal Peptide Serum", "serum", 38, "sku-06"],
  ["Balancing Azelaic Gel", "treatment", 29, "sku-07"],
  ["Overnight Dew Serum", "serum", 42, "sku-08"],
  ["Root Ritual Scalp Drops", "scalp serum", 36, "sku-09"],
  ["Honey Wash Shampoo", "shampoo", 24, "sku-10"],
  ["Silk Rinse Conditioner", "conditioner", 26, "sku-11"],
  ["Soft Focus Hair Mask", "mask", 32, "sku-12"],
  ["Golden Hour Body Oil", "body oil", 34, "sku-13"],
  ["Pink Clay Body Soufflé", "body cream", 28, "sku-14"],
  ["Apricot Gel Wash", "body wash", 22, "sku-15"],
  ["Green Room Hand Cream", "hand cream", 18, "sku-16"],
  ["Milky Ceramide Cleanser", "cleanser", 24, "pairing-1"],
  ["Dew Drop Essence", "toner", 30, "pairing-2"],
  ["Day Shield SPF 50", "sun care", 32, "pairing-3"],
  ["Rose Lip Recovery", "lip care", 16, "pairing-4"],
];

export const showcase: ThemeShowcase = {
  storeName: "Beauty Klub",
  products: items.map(([name, , price, image], idx) => ({
    name,
    price,
    image: `${IMG}/${image}.webp`,
    ...(idx === 0
      ? {
          gallery: [`${IMG}/gallery-open.webp`, `${IMG}/gallery-texture.webp`, `${IMG}/gallery-hand.webp`],
          description:
            "A cushiony daily moisturiser with ceramides, squalane and oat lipids. It melts into skin, leaves a soft finish and layers comfortably under SPF.",
        }
      : {}),
  })),
  categories: items.map(([, kind, , image]) => ({ name: kind, image: `${IMG}/${image}.webp` })),
};
