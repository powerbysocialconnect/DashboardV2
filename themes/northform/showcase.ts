import type { ThemeShowcase } from "@/lib/themes/showcase";

const IMG = "/themes/northform";
const PROD = `${IMG}/products`;

/**
 * Shared showcase for Northform (used by both /theme-preview/northform?showcase=1 and new stores).
 * Uses dedicated 4:5 product photos under public/themes/northform/products/ and keeps the 3
 * campaign images for banners and lookbook imagery only.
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
    { name: "Field Overshirt", price: 110, image: `${PROD}/field-overshirt.jpg`, description: "Heavyweight olive cotton overshirt cut for everyday layering." },
    { name: "Ribbed Crew Knit", price: 95, image: `${PROD}/ribbed-crew-knit.jpg`, description: "Midweight charcoal wool-blend knit with structured cuffs." },
    { name: "Studio Work Jacket", price: 145, image: `${PROD}/studio-work-jacket.jpg`, description: "Relaxed navy utility jacket in brushed cotton twill." },
    { name: "Tapered Twill Trouser", price: 88, image: `${PROD}/tapered-twill-trouser.jpg`, description: "Clean black straight-taper twill trouser for daily wear." },
    { name: "Heavyweight Loopback Hoodie", price: 120, image: `${PROD}/heavyweight-loopback-hoodie.jpg`, description: "Boxy taupe hooded sweatshirt in 480gsm loopback fleece." },
    { name: "Structured Canvas Cap", price: 38, image: `${PROD}/structured-canvas-cap.jpg`, description: "Six-panel dark olive washed canvas cap with tonal stitch." },
    { name: "Relaxed Poplin Shirt", price: 78, image: `${PROD}/relaxed-poplin-shirt.jpg`, description: "Crisp slate blue cotton poplin shirt with dropped shoulder." },
    { name: "Merino Beanie", price: 42, image: `${PROD}/merino-beanie.jpg`, description: "Fine-ribbed dark olive and charcoal merino wool watch cap." },
  ],
};

export default showcase;
