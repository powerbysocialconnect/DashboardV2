import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/northform";

/**
 * Shared showcase for Northform (used by both /theme-preview/northform?showcase=1 and new stores).
 * Note: public/themes/northform currently ships 3 campaign images; individual product photos
 * can replace these paths once supplied without changing the structure.
 */
export const showcase: ThemeShowcase = {
  storeName: "Northform",
  byDefault: true,
  categories: [
    { name: "Outerwear", image: `${IMG}/legacy-campaign.webp` },
    { name: "Knitwear", image: `${IMG}/lookbook-campaign.webp` },
    { name: "Essentials", image: `${IMG}/creator-campaign.webp` },
  ],
  products: [
    { name: "Field Overshirt", price: 110, image: `${IMG}/legacy-campaign.webp`, description: "Heavyweight cotton overshirt cut for everyday layering." },
    { name: "Ribbed Crew Knit", price: 95, image: `${IMG}/lookbook-campaign.webp`, description: "Midweight wool-blend knit with structured cuffs." },
    { name: "Studio Work Jacket", price: 145, image: `${IMG}/creator-campaign.webp`, description: "Relaxed utility jacket in brushed cotton twill." },
    { name: "Tapered Twill Trouser", price: 88, image: `${IMG}/legacy-campaign.webp`, description: "Clean straight-taper silhouette for daily wear." },
    { name: "Heavyweight Loopback Hoodie", price: 120, image: `${IMG}/lookbook-campaign.webp`, description: "Boxy hooded sweatshirt in 480gsm loopback fleece." },
    { name: "Structured Canvas Cap", price: 38, image: `${IMG}/creator-campaign.webp`, description: "Six-panel washed canvas cap with tonal stitch." },
    { name: "Relaxed Poplin Shirt", price: 78, image: `${IMG}/legacy-campaign.webp`, description: "Crisp cotton poplin shirt with dropped shoulder." },
    { name: "Merino Beanie", price: 42, image: `${IMG}/lookbook-campaign.webp`, description: "Fine-ribbed merino wool watch cap." },
  ],
};

export default showcase;
