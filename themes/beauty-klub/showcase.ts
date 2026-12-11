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
  // A getter, so the demo sale end dates are worked out fresh on every preview request.
  get sections() {
    return demoSections();
  },
};

/** Time from now as an ISO date, so the demo countdown never runs out. */
function fromNow(days: number, h: number, m: number, s: number): string {
  return new Date(Date.now() + (((days * 24 + h) * 60 + m) * 60 + s) * 1000).toISOString();
}

/**
 * Demo-only content for the showcase preview and picker screenshots. Real stores
 * start from the honest definition defaults (no offers, claims or countdowns).
 */
function demoSections(): Record<string, Record<string, unknown>> {
  const footerLink = (label: string) => ({ label, url: "/#footer" });
  return {
    header: {
      monogramFirst: "b",
      monogramSecond: "k",
      wordmarkText: "beauty klub",
      tagline: "skincare with you",
      homeLabel: "Beauty Klub home",
      searchPlaceholder: "Search serums, creams, hair care",
      searchEmptyHint: "Try a product name or a type such as serum, cream or oil.",
    },
    // Off like the demo (founder, 11 Dec): the category menu already has these links.
    utility_bar: { enabled: false, rightLabel: "Sale", rightUrl: "/#sale" },
    category_nav: {
      items: [
        { label: "Brands", url: "/#brands" },
        { label: "New Arrivals", url: "/#new" },
        { label: "Promotions", url: "/#sale" },
        { label: "Customer Days", url: "/#sale" },
        { label: "Stores", url: "/#footer" },
        { label: "Gift Cards", url: "/#footer" },
        { label: "Up to 50% off", url: "/#sale" },
      ],
      highlightLast: true,
    },
    hero_wordmark: { text: "beauty klub" },
    brand_strip: { enabled: true },
    wordmark_divider: { text: "beauty klub" },
    announcement_bar: { text: "10% off your first order when you spend £100", showOn: "product" },
    countdown_banners: {
      items: [
        { image: `${IMG}/campaign-still-life.webp`, imageAlt: "Skincare bottles on pink plinths", url: "/#new", endsAt: fromNow(14, 4, 36, 36) },
        { image: `${IMG}/campaign-portrait.webp`, imageAlt: "Close-up portrait of two skincare models", url: "/#new", endsAt: fromNow(7, 12, 45, 36) },
      ],
    },
    product_card: {
      swatches: [{ color: "#D5AD77" }, { color: "#D89E9B" }, { color: "#AE9CBD" }, { color: "#9DA992" }],
      sizes: "30 ml, 50 ml, 100 ml",
    },
    product_main: {
      sizeChip: "50 ml",
      formulaLabel: "Original Formula",
      formulaLabelMobile: "01 · Original",
      sizeLineValue: "50 ml | 1.7 fl. oz.",
    },
    product_accordions: {
      items: [
        { title: "Specification", body: "", source: "description", open: true, enabled: true },
        { title: "Review", body: "Reviews will appear here.", source: "custom", open: false, enabled: true },
        { title: "Compound", body: "Ceramides, squalane and oat lipids.", source: "custom", open: false, enabled: true },
        { title: "Application", body: "Massage a small amount into clean skin morning and evening.", source: "custom", open: false, enabled: true },
        { title: "Additional information", body: "50 ml | 1.7 fl. oz.", source: "custom", open: false, enabled: true },
      ],
    },
    cart_drawer: {
      promoEnabled: true,
      promoThreshold: 100,
      promoReward: "10% off",
      promoDoneText: "Your bag qualifies for 10% off",
      deliveryNote: "Free UK delivery on orders over £50",
    },
    footer: {
      brandName: "Beauty Klub Online Skincare Store",
      copyrightText: "© Beauty Klub",
      newsletterHeading: "Get Beauty Klub news",
      wordmarkText: "beauty klub",
      showCity: true,
      cityOptions: "London, Manchester, Edinburgh",
      menu1Links: [
        { label: "Brands", url: "/#brands" },
        { label: "New Arrivals", url: "/#new" },
        { label: "Promotions", url: "/#sale" },
        { label: "Customer Days", url: "/#sale" },
      ],
      menu2Links: ["Delivery", "Return Policy", "Gift Card", "Loyalty Program"].map(footerLink),
      legalLinks: ["Privacy Policy", "Public Offer", "User Agreement", "Site Map"].map(footerLink),
      menu3Title: "About the company",
      menu3Links: ["About Us", "Reviews", "Contacts", "Stores"].map(footerLink),
      showNewsletter: true,
      showApp: true,
      appUrl: "/#footer",
      socialLinks: [footerLink("Instagram"), footerLink("Facebook"), footerLink("YouTube"), footerLink("TikTok")],
    },
  };
}
