export interface ThemeFixtureData {
  store: any;
  products: any[];
  categories: any[];
  headerPages: { title: string; slug: string }[];
  footerPages: { title: string; slug: string }[];
  customPage: any;
  /** The owner's visible projects (website themes), loaded for the editor preview. */
  projects?: import("@/lib/portfolio/loadProjects").ProjectSummary[];
  /** The owner's newest published posts (website themes), loaded for the editor preview. */
  posts?: import("@/lib/blog/loadPosts").PostSummary[];
}

const PIXEL_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='1000' viewBox='0 0 800 1000'%3E%3Crect width='800' height='1000' fill='%23e5e5e5'/%3E%3C/svg%3E";
const BLACK_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='1000' viewBox='0 0 800 1000'%3E%3Crect width='800' height='1000' fill='%23111111'/%3E%3C/svg%3E";
const BROWN_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='1000' viewBox='0 0 800 1000'%3E%3Crect width='800' height='1000' fill='%236b4226'/%3E%3C/svg%3E";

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

  allProducts[1] = {
    ...allProducts[1],
    id: "fixture-prod-bodysuit",
    name: "Test Bodysuit",
    description: "Sculpted studio bodysuit with variant colourways.",
    price: 55,
    compare_at_price: null,
    stock: 0,
    sku: "BODY-001",
    image_urls: [BLACK_SVG, BROWN_SVG],
    images: [BLACK_SVG, BROWN_SVG],
    product_option_groups: [
      {
        id: "og-colour",
        name: "Colour",
        position: 0,
        product_option_values: [
          { id: "ov-black", value: "Black" },
          { id: "ov-brown", value: "Brown" },
        ],
      },
    ],
    product_variants: [
      {
        id: "var-black",
        sku: "BODY-BLK",
        price: 55,
        compare_at_price: null,
        stock: 5,
        image_url: BLACK_SVG,
        active: true,
        is_default: true,
        product_variant_options: [
          {
            option_value_id: "ov-black",
            product_option_values: {
              id: "ov-black",
              value: "Black",
              option_group_id: "og-colour",
            },
          },
        ],
      },
      {
        id: "var-brown",
        sku: "BODY-BRN",
        price: 60,
        compare_at_price: null,
        stock: 0,
        image_url: BROWN_SVG,
        active: true,
        is_default: false,
        product_variant_options: [
          {
            option_value_id: "ov-brown",
            product_option_values: {
              id: "ov-brown",
              value: "Brown",
              option_group_id: "og-colour",
            },
          },
        ],
      },
    ],
  } as any;

  return {
    store: {
      id: "fixture-store-id",
      name: "Fixture Studio",
      subdomain: "fixture-shop",
      currency,
      logo_url: showLogo ? PIXEL_SVG : null,
      // Like a new store: the footer words come from the theme's own defaults.
      footer_headline: "",
      footer_description: "",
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
