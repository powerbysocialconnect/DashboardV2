export interface ThemeFixtureData {
  store: any;
  products: any[];
  categories: any[];
  headerPages: { title: string; slug: string }[];
  footerPages: { title: string; slug: string }[];
  customPage: any;
}

const PIXEL_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='1000' viewBox='0 0 800 1000'%3E%3Crect width='800' height='1000' fill='%23e5e5e5'/%3E%3C/svg%3E";

export function buildThemeFixture(options?: {
  productCount?: number;
  categoryCount?: number;
  currency?: string;
  showLogo?: boolean;
}): ThemeFixtureData {
  const productCount = options?.productCount ?? 12;
  const categoryCount = options?.categoryCount ?? 4;
  const currency = options?.currency || "GBP";
  const showLogo = options?.showLogo ?? false;

  const allCategories = [
    { id: "cat-1", name: "Outerwear", slug: "outerwear", image_url: PIXEL_SVG },
    { id: "cat-2", name: "Knitwear", slug: "knitwear", image_url: PIXEL_SVG },
    { id: "cat-3", name: "Accessories", slug: "accessories", image_url: PIXEL_SVG },
    { id: "cat-4", name: "Footwear", slug: "footwear", image_url: PIXEL_SVG },
  ];

  const allProducts = Array.from({ length: 12 }, (_, idx) => {
    const n = idx + 1;
    const isSoldOut = n === 3;
    const isLongName = n === 5;
    const hasNoImage = n === 7;
    return {
      id: `fixture-prod-${n}`,
      store_id: "fixture-store-id",
      name: isLongName
        ? "Heavyweight Double-Faced Cashmere Overcoat Limited Archive Edition"
        : `Studio Piece ${String(n).padStart(2, "0")}`,
      description: "Minimalist studio garment crafted for daily wear.",
      price: 45 + idx * 15,
      compare_at_price: idx % 3 === 0 ? 65 + idx * 15 : null,
      stock: isSoldOut ? 0 : 10,
      sku: `FIX-${100 + n}`,
      image_urls: hasNoImage ? [] : [PIXEL_SVG],
      images: hasNoImage ? [] : [PIXEL_SVG],
      category_id: allCategories[idx % allCategories.length].id,
      is_active: true,
    };
  });

  return {
    store: {
      id: "fixture-store-id",
      name: "Fixture Studio",
      subdomain: "fixture-shop",
      currency,
      logo_url: showLogo ? PIXEL_SVG : null,
      footer_headline: "Crafted for modern wardrobes",
      footer_description: "Independent design studio and storefront.",
      social_links: {
        instagram: "https://instagram.com/fixturestudio",
        x: "https://x.com/fixturestudio",
      },
    },
    products: allProducts.slice(0, Math.max(0, productCount)),
    categories: allCategories.slice(0, Math.max(0, categoryCount)),
    headerPages: [
      { title: "About", slug: "about" },
      { title: "FAQ", slug: "faq" },
    ],
    footerPages: [
      { title: "About", slug: "about" },
      { title: "FAQ", slug: "faq" },
      { title: "Contact", slug: "contact" },
    ],
    customPage: {
      id: "fixture-page-about",
      title: "About Fixture Studio",
      slug: "about",
      is_published: true,
      content_json: [
        {
          id: "sec-1",
          type: "text",
          heading: "Our Story",
          content: "Built as a clean storefront fixture for PixeoCommerce themes.",
        },
        {
          id: "sec-2",
          type: "faq_accordion",
          heading: "Frequently Asked Questions",
          items: [
            { question: "How fast is shipping?", answer: "Orders ship within 24 hours." },
          ],
        },
      ],
    },
  };
}
