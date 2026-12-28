import {
  createStallThemeDefinition,
  type StallThemePresetOptions,
} from "@/components/themes/stall-kit/StallThemeDefinition";

const BASE = "/themes/la-famous-boutique";

export interface LfbSampleProduct {
  id: string;
  title: string;
  shortTitle?: string;
  category: string;
  price: number;
  image: string;
  gallery?: string[];
  colours: Array<{ name: string; hex: string }>;
  sizes: string[];
  soldOutSizes?: string[];
  isNew?: boolean;
  details: string;
  care: string;
}

export const LFB_SAMPLE_PRODUCTS: LfbSampleProduct[] = [
  {
    id: "amara",
    title: "Amara Ruched Mini Dress",
    category: "Mini Dresses",
    price: 56,
    image: `${BASE}/img/new-arrivals/product-1.jpg`,
    colours: [{ name: "Burgundy", hex: "#4E1424" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    isNew: true,
    details: "Long-sleeved mini dress with ruching along one side.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "sloane",
    title: "Sloane Tailored Set",
    category: "Sets",
    price: 68,
    image: `${BASE}/img/new-arrivals/product-2.jpg`,
    colours: [{ name: "Chocolate", hex: "#3B2520" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    isNew: true,
    details: "Tailored waistcoat with matching high-waisted trousers.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "celine",
    title: "Celine Satin Maxi Dress",
    category: "Maxi Dresses",
    price: 62,
    image: `${BASE}/img/new-arrivals/product-3.jpg`,
    colours: [{ name: "Buttercream", hex: "#EFDFAE" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    soldOutSizes: ["M"],
    isNew: true,
    details: "Satin maxi dress with a cowl neckline and thin straps.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "margot",
    title: "Margot Halter Mini Dress",
    category: "Mini Dresses",
    price: 48,
    image: `${BASE}/img/new-arrivals/product-4.jpg`,
    colours: [{ name: "Black", hex: "#191717" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    isNew: true,
    details: "Halter-neck mini dress with a loose A-line shape.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "mila",
    title: "Mila Metallic Top",
    category: "Tops",
    price: 34,
    image: `${BASE}/img/shop-the-hype/product-1.jpg`,
    colours: [{ name: "Silver", hex: "#B9B7BB" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    details: "One-shoulder metallic top with a gathered front.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "vera",
    title: "Vera Blazer Dress",
    category: "Midi Dresses",
    price: 65,
    image: `${BASE}/img/shop-the-hype/product-2.jpg`,
    colours: [{ name: "Red", hex: "#A50D1E" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    details: "Double-breasted blazer dress with structured shoulders.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "lola",
    title: "Lola Satin Skirt",
    category: "Skirts",
    price: 39,
    image: `${BASE}/img/shop-the-hype/product-3.jpg`,
    colours: [{ name: "Black", hex: "#191717" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    details: "High-waisted satin skirt. The knitted top is not included.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "valentina",
    title: "Valentina Drape Mini",
    category: "Mini Dresses",
    price: 54,
    image: `${BASE}/img/shop-the-hype/product-4.jpg`,
    colours: [{ name: "Pearl", hex: "#CFC6C2" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    details: "One-shoulder mini dress with a draped waist.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "sienna",
    title: "Sienna Asymmetric Mini Dress",
    shortTitle: "Sienna Asymmetric Mini",
    category: "Occasion Dresses",
    price: 58,
    image: `${BASE}/img/product-page/sienna-front.jpg`,
    gallery: [
      `${BASE}/img/product-page/sienna-front.jpg`,
      `${BASE}/img/product-page/sienna-back.jpg`,
      `${BASE}/img/product-page/sienna-fabric.jpg`,
      `${BASE}/img/product-page/sienna-profile.jpg`,
    ],
    colours: [
      { name: "Oxblood", hex: "#681B29" },
      { name: "Black", hex: "#191717" },
      { name: "Caramel", hex: "#865B46" },
    ],
    sizes: ["XS", "S", "M", "L", "XL", "1X", "2X", "3X"],
    isNew: true,
    details: "Long-sleeved mini dress with an asymmetric neckline and a gathered, close-fitting shape.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "noir",
    title: "Noir Drape Mini Dress",
    category: "Mini Dresses",
    price: 49.95,
    image: `${BASE}/img/shop-the-look/noir-quick-shop.jpg`,
    colours: [{ name: "Black", hex: "#191717" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    details: "One-shoulder mini dress with a draped side panel.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "ruby",
    title: "Ruby Satin Slip Dress",
    category: "Midi Dresses",
    price: 59,
    image: `${BASE}/img/shop-the-look/look-2.jpg`,
    colours: [{ name: "Ruby", hex: "#8E1420" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    details: "Satin slip dress with a cowl neckline and thin straps.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "maren",
    title: "Maren High-Neck Maxi",
    category: "Maxi Dresses",
    price: 64,
    image: `${BASE}/img/shop-the-look/look-3.jpg`,
    colours: [{ name: "Cocoa", hex: "#4F2A22" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    details: "Sleeveless maxi dress with a high neck and a gathered waist.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
  {
    id: "gala",
    title: "Gala Beaded Mini Dress",
    category: "Occasion Dresses",
    price: 72,
    image: `${BASE}/img/shop-the-look/look-4.jpg`,
    colours: [{ name: "Champagne", hex: "#C9AC83" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    details: "Beaded mini dress with thin straps and a draped skirt.",
    care: "Sample care note: the stall owner adds the fabric and washing details here.",
  },
];

export const LFB_SAMPLE_COLLECTIONS = [
  { image: `${BASE}/img/collections/edit-1.jpg`, label: "Evening Edit", link: "/#lfb-arrivals" },
  { image: `${BASE}/img/collections/edit-2.jpg`, label: "Weekend Co-ords", link: "/#lfb-hype" },
  { image: `${BASE}/img/collections/edit-3.jpg`, label: "Winter Layers", link: "/#lfb-arrivals" },
  { image: `${BASE}/img/collections/edit-4.jpg`, label: "Party Season", link: "/#lfb-looks" },
];

export const LFB_SAMPLE_LOOKS = [
  { image: `${BASE}/img/shop-the-look/look-1.jpg`, alt: "Black one-shoulder draped mini dress on a city street", productId: "noir" },
  { image: `${BASE}/img/shop-the-look/look-2.jpg`, alt: "Red satin slip dress in a velvet booth", productId: "ruby" },
  { image: `${BASE}/img/shop-the-look/look-3.jpg`, alt: "Brown high-neck maxi dress outside a restaurant", productId: "maren" },
  { image: `${BASE}/img/shop-the-look/look-4.jpg`, alt: "Beaded champagne mini dress on a balcony at night", productId: "gala" },
];

export const LA_FAMOUS_PRESET: StallThemePresetOptions = {
  code: "la-famous-boutique",
  name: "La Famous Boutique",
  description:
    "Custom editorial boutique stall theme with Editorial Serif logo, crisp white, noir ink and red accents, Instrument Serif promo banner, square Noir buttons, burgundy size selector, quick shop, and real stall bag.",
  minPlan: "Stall Basic",
  freeOnPlans: ["stall-basic", "stall-plus", "stall-pro"],
  look: {
    headingFont: "Georgia",
    bodyFont: "Arial",
    headingStyle: "normal",
    headingWeight: "400",
    buttonStyle: "square",
    cardStyle: "square",
    iconSet: "signal",
    pageBackground: "none",
    pattern: "dots",
    status: { openBg: "#F5F5F5", openText: "#0E0E0E", closedBg: "#EDEDED", closedText: "#565656" },
  },
  colorPresets: [
    {
      name: "La Famous Noir",
      background: "#FFFFFF",
      surface: "#F5F5F5",
      text: "#0E0E0E",
      muted: "#565656",
      accent: "#DC2626",
      accentText: "#FFFFFF",
      border: "#DADADA",
      details: {
        base: "#FFFFFF",
        cardBg: "#FFFFFF",
        bannerBg: "#0E0E0E",
        bannerText: "#FFFFFF",
        heroPink: "#E7E6E8",
        heroLilac: "#F5F5F5",
        heroSill: "#A5A5A8",
        featureBg: "#F5F5F5",
        tintBg: "#F5F5F5",
        shareBg: "#FFFFFF",
        shareText: "#0E0E0E",
        footerBg: "#0E0E0E",
        footerText: "#E7E7E7",
        soldBg: "#0E0E0E",
        soldText: "#FFFFFF",
        stockBg: "#F5F5F5",
        stockText: "#0E0E0E",
        btnBg: "#151518",
        btnText: "#FFFFFF",
        btnLine: "#151518",
        btn2Bg: "#FFFFFF",
        btn2Text: "#151518",
        btn2Line: "#A5A5A8",
      },
    },
  ],
  sample: {
    stallName: "La Famous Boutique",
    heroTitle: "Night out ready",
    heroSubtitle: "Bodycon minis, co-ords and going-out looks.",
    bannerImage: `${BASE}/img/hero/hero-desktop.jpg`,
    bannerFocus: "left",
    avatarImage: `${BASE}/logo/lafamous-editorial-serif-light.svg`,
    location: "London, UK",
    bio: "Dresses, sets and evening looks.",
    socialShape: "square",
    socials: [{ slug: "instagram", label: "Instagram", handle: "@lafamousboutique", bgColor: "#FFFFFF", fgColor: "#0E0E0E" }],
    pinnedTitle: "Sienna Asymmetric Mini Dress",
    pinnedMeta: "Oxblood · Size S",
    pinnedPrice: 58,
    pinnedImage: `${BASE}/img/product-page/sienna-front.jpg`,
    pinnedPostage: 3.95,
    pinnedPostageService: "UK Standard",
    pinnedCategory: "Dresses",
    pinnedDescription: "Long-sleeved mini dress with an asymmetric neckline and a gathered, close-fitting shape.",
    pinnedSize: "S",
    pinnedCondition: "New",
    pinnedFacts: [
      { label: "Size", value: "S" },
      { label: "Colour", value: "Oxblood" },
    ],
    shippingServices: [
      { id: "std-uk", carrierName: "Royal Mail", serviceName: "UK Standard", speed: "Standard", tracked: true, priceMinor: 395, days: "2–4 working days" },
    ],
    pinnedGallery: [
      `${BASE}/img/product-page/sienna-front.jpg`,
      `${BASE}/img/product-page/sienna-back.jpg`,
      `${BASE}/img/product-page/sienna-fabric.jpg`,
      `${BASE}/img/product-page/sienna-profile.jpg`,
    ],
    pinnedOneOfOne: false,
    pinnedDigital: false,
    embedEnabled: false,
    embedUrl: "",
    embedProviderLabel: "",
    embedTitle: "",
    embedArtist: "",
    embedCover: "",
    catalogHeading: "New Arrivals",
    categories: ["Dresses", "Sets", "Tops", "Outerwear", "Accessories"],
    items: LFB_SAMPLE_PRODUCTS.slice(0, 4).map((p) => ({
      id: p.id,
      title: p.title,
      price: p.price,
      postage: 3.95,
      category: p.category,
      image: p.image,
      sold: false,
      size: "S",
      condition: "New",
    })),
    cartItems: [
      {
        id: "sienna",
        name: "Sienna Asymmetric Mini Dress",
        price: 58,
        postage: 3.95,
        image: `${BASE}/img/product-page/sienna-profile.jpg`,
        meta: "Oxblood / Size S",
      },
    ],
    shareUrl: "lafamousboutique.pixeocommerce.com",
    qrImage: "",
  },
};

const laFamousTheme = createStallThemeDefinition(LA_FAMOUS_PRESET);
laFamousTheme.ownsAnnouncementBar = true;
laFamousTheme.builtInBrowserIcon = {
  icon: `${BASE}/logo/favicon.svg`,
  apple: `${BASE}/logo/apple-touch-icon.png`,
};

const gridToken = laFamousTheme.editableTokens?.find((t) => t.key === "gridColumns");
if (gridToken) gridToken.defaultValue = "4";
const cornersToken = laFamousTheme.editableTokens?.find((t) => t.key === "corners");
if (cornersToken) cornersToken.defaultValue = "none";

// Add editable La Famous Boutique token defaults
if (laFamousTheme.editableTokens) {
  laFamousTheme.editableTokens.push(
    { key: "la-famous-boutique_pickedColor", label: "Selected size box", type: "color", defaultValue: "#641F30" },
    { key: "la-famous-boutique_campaignColor", label: "Campaign red", type: "color", defaultValue: "#E11D2E" },
    { key: "la-famous-boutique_bannerKickerColor", label: "Promo banner kicker red", type: "color", defaultValue: "#C91D31" }
  );
}

laFamousTheme.supportsWishlist = true;

const announcementSec = laFamousTheme.editableSections?.find((s) => s.id === "announcement_bar");
if (announcementSec) {
  announcementSec.defaultEnabled = true;
  announcementSec.supportsToggle = true;
  announcementSec.fields = announcementSec.fields
    .filter((f) => f.key !== "linkLabel" && f.key !== "linkUrl" && f.key !== "link")
    .map((f) =>
      f.key === "text"
        ? { ...f, defaultValue: "FREE UK DELIVERY ON ORDERS OVER £75", liveValue: "", isDemo: true }
        : f
    );
  const textIdx = announcementSec.fields.findIndex((f) => f.key === "text");
  const linkField = { key: "link", label: "Link to", type: "url" as const, defaultValue: "" };
  if (textIdx >= 0) {
    announcementSec.fields.splice(textIdx + 1, 0, linkField);
  } else {
    announcementSec.fields.push(linkField);
  }
}

const headerSec = laFamousTheme.editableSections?.find((s) => s.id === "header");
if (headerSec) {
  headerSec.description = "Logo, menu tab, search, and category dropdown promo. Edit categories and subcategories in Items (/dashboard/stall/items#categories).";
  headerSec.fields.push(
    { key: "logoDark", label: "Footer logo (light on dark)", type: "image", defaultValue: `${BASE}/logo/lafamous-editorial-serif-dark.svg` },
    { key: "tabLabel", label: "Header tab label", type: "text", defaultValue: "WOMEN", liveValue: "", isSample: true },
    { key: "searchPlaceholder", label: "Search placeholder", type: "text", defaultValue: "Search dresses, sets and more", isSample: true },
    { key: "showPromoAd", label: "Show menu promo card", type: "boolean", defaultValue: true },
    { key: "promoImageUrl", label: "Menu promo image", type: "image", defaultValue: `${BASE}/img/navigation/dresses-promo.jpg` },
    { key: "promoHeading", label: "Menu promo heading", type: "text", defaultValue: "The Occasion Edit", isSample: true },
    { key: "promoLabel", label: "Menu promo link label", type: "text", defaultValue: "Shop Dresses", isSample: true },
    { key: "promoLink", label: "Menu promo link", type: "url", defaultValue: "/#lfb-arrivals" },
    { key: "promoAlt", label: "Menu promo image description", type: "text", defaultValue: "Champagne satin dress on a rose backdrop", isSample: true },
    { key: "messageLabel", label: "Message button label", type: "text", defaultValue: "Message us" }
  );
}

const profileSec = laFamousTheme.editableSections?.find((s) => s.id === "profile");
if (profileSec) {
  profileSec.label = "Hero & strip";
  profileSec.fields.push(
    { key: "heroPhoneImage", label: "Hero phone image (390)", type: "image", defaultValue: `${BASE}/img/hero/hero-phone.jpg` },
    { key: "heroAlt", label: "Hero image description", type: "text", defaultValue: "Three models wearing a black cut-out mini dress, black co-ord set, and pink ribbed mini dress", isSample: true },
    { key: "heroEyebrow", label: "Hero eyebrow", type: "text", defaultValue: "NEW IN THIS WEEK", isSample: true },
    { key: "heroCta", label: "Hero button label", type: "text", defaultValue: "Shop new in", isSample: true },
    { key: "heroCtaLink", label: "Hero button link", type: "url", defaultValue: "" },
    { key: "stripEnabled", label: "Show strip under hero", type: "boolean", defaultValue: true },
    { key: "stripText", label: "Strip text", type: "text", defaultValue: "DRESS FOR THE OCCASION", isSample: true },
    { key: "stripCta", label: "Strip link label", type: "text", defaultValue: "EXPLORE DRESSES", isSample: true },
    {
      key: "stripCategory",
      label: "Strip category link",
      type: "category_link",
      defaultValue: "__all__",
    },
    {
      key: "stripCtaLink",
      label: "Custom link URL",
      type: "url",
      defaultValue: "/shop",
      visibleWhen: { field: "stripCategory", equals: "__custom__" },
    }
  );
}

const catalogSec = laFamousTheme.editableSections?.find((s) => s.id === "catalog");
if (catalogSec) {
  catalogSec.label = "New Arrivals";
  catalogSec.helpTip = { text: "Shows your newest items automatically, or choose your own." };
  // La Famous Boutique does not render category tabs inside New Arrivals.
  catalogSec.fields = catalogSec.fields.filter((f) => f.key !== "showCategoryTabs");
  for (const f of catalogSec.fields) {
    if (f.key === "heading") {
      f.defaultValue = "New Arrivals";
      f.liveValue = "New Arrivals";
    }
  }
  catalogSec.fields.push(
    {
      key: "productIds",
      label: "Choose items (optional)",
      type: "product_multi",
      max: 12,
      defaultValue: [],
      hint: "Your picks show first, in your order. Newest items fill any spaces left. Leave empty to show your newest items automatically.",
    },
    {
      key: "count",
      label: "Items shown",
      type: "select",
      defaultValue: "4",
      options: [
        { label: "4 items", value: "4" },
        { label: "8 items", value: "8" },
        { label: "12 items", value: "12" },
      ],
    },
    { key: "linkLabel", label: "View all label", type: "text", defaultValue: "VIEW ALL" },
    { key: "linkUrl", label: "View all link", type: "url", defaultValue: "/shop" },
    { key: "newTagLabel", label: "Product NEW tag label", type: "text", defaultValue: "NEW" },
    { key: "sizeGuideText", label: "Item page: size guide text (leave blank to hide link)", type: "text", defaultValue: "" },
    { key: "makeOfferLabel", label: "Item page: make an offer button label", type: "text", defaultValue: "Make an offer" }
  );
}

if (laFamousTheme.editableSections) {
  const extraSections = [
    {
      id: "promo_banner",
      type: "lfb_promo_banner",
      zone: "page" as const,
      pages: ["home" as const],
      label: "Promo banner (MAKE AN ENTRANCE.)",
      helpTip: { text: "Full-width campaign banner directly below New Arrivals." },
      supportsToggle: true,
      defaultEnabled: true,
      reorderable: false,
      fields: [
        { key: "image", label: "Desktop image (1440)", type: "image" as const, defaultValue: `${BASE}/img/promo-banner/make-an-entrance-1440.webp` },
        { key: "phoneImage", label: "Phone image (390)", type: "image" as const, defaultValue: `${BASE}/img/promo-banner/make-an-entrance-390.webp` },
        { key: "alt", label: "Image description", type: "text" as const, defaultValue: "Four models in black and charcoal playsuits on a grey studio backdrop", isSample: true },
        { key: "kicker", label: "Kicker", type: "text" as const, defaultValue: "The going-out edit", isSample: true },
        { key: "headline", label: "Headline line 1", type: "text" as const, defaultValue: "MAKE AN", isSample: true },
        { key: "headlineItalic", label: "Headline line 2 (italic)", type: "text" as const, defaultValue: "ENTRANCE.", isSample: true },
        { key: "body", label: "Body line", type: "text" as const, defaultValue: "Statement fits for wherever the night goes.", isSample: true },
        { key: "cta", label: "Button label", type: "text" as const, defaultValue: "Shop the edit", isSample: true },
        { key: "ctaLink", label: "Button link", type: "url" as const, defaultValue: "/#lfb-hype" },
      ],
    },
    {
      id: "hype_row",
      type: "lfb_hype_row",
      zone: "page" as const,
      pages: ["home" as const],
      label: "Shop the Hype",
      helpTip: { text: "Row of 4 featured items picked and ordered by the owner." },
      supportsToggle: true,
      defaultEnabled: true,
      reorderable: false,
      fields: [
        { key: "heading", label: "Heading", type: "text" as const, defaultValue: "Shop the Hype", isSample: true },
        {
          key: "productIds",
          label: "Featured items (up to 4)",
          type: "product_multi" as const,
          max: 4,
          photoOverrideKey: "photoOverrides",
          defaultValue: [],
          hint: "Pick up to 4 items and optionally set a photo for this section only. Leave empty to show your newest items automatically.",
        },
      ],
    },
    {
      id: "collections_edit",
      type: "lfb_collections_edit",
      zone: "page" as const,
      pages: ["home" as const],
      label: "The collection edit",
      helpTip: { text: "4 collection tiles across on desktop, 2x2 on phone." },
      supportsToggle: true,
      showAllFields: true,
      defaultEnabled: true,
      reorderable: false,
      fields: [
        { key: "heading", label: "Heading", type: "text" as const, defaultValue: "The collection edit", isSample: true },
        { key: "tile1Label", label: "Tile 1 label", type: "text" as const, defaultValue: "Evening Edit", isSample: true },
        { key: "tile1Image", label: "Tile 1 image", type: "image" as const, defaultValue: `${BASE}/img/collections/edit-1.jpg` },
        { key: "tile1Link", label: "Tile 1 link", type: "url" as const, defaultValue: "/#lfb-arrivals" },
        { key: "tile2Label", label: "Tile 2 label", type: "text" as const, defaultValue: "Weekend Co-ords", isSample: true },
        { key: "tile2Image", label: "Tile 2 image", type: "image" as const, defaultValue: `${BASE}/img/collections/edit-2.jpg` },
        { key: "tile2Link", label: "Tile 2 link", type: "url" as const, defaultValue: "/#lfb-hype" },
        { key: "tile3Label", label: "Tile 3 label", type: "text" as const, defaultValue: "Winter Layers", isSample: true },
        { key: "tile3Image", label: "Tile 3 image", type: "image" as const, defaultValue: `${BASE}/img/collections/edit-3.jpg` },
        { key: "tile3Link", label: "Tile 3 link", type: "url" as const, defaultValue: "/#lfb-arrivals" },
        { key: "tile4Label", label: "Tile 4 label", type: "text" as const, defaultValue: "Party Season", isSample: true },
        { key: "tile4Image", label: "Tile 4 image", type: "image" as const, defaultValue: `${BASE}/img/collections/edit-4.jpg` },
        { key: "tile4Link", label: "Tile 4 link", type: "url" as const, defaultValue: "/#lfb-looks" },
      ],
    },
    {
      id: "hype_row_2",
      type: "lfb_hype_row_2",
      zone: "page" as const,
      pages: ["home" as const],
      label: "Second product row",
      helpTip: { text: "A second row of 4 items below The collection edit, with its own heading and items." },
      supportsToggle: true,
      defaultEnabled: true,
      reorderable: false,
      fields: [
        { key: "heading", label: "Heading", type: "text" as const, defaultValue: "Shop the Hype", isSample: true },
        {
          key: "productIds",
          label: "Featured items (up to 4)",
          type: "product_multi" as const,
          max: 4,
          photoOverrideKey: "photoOverrides",
          defaultValue: [],
          hint: "Pick up to 4 items and optionally set a photo for this section only. Leave empty to show your newest items automatically.",
        },
      ],
    },
    {
      id: "hype_row_3",
      type: "lfb_hype_row_3",
      zone: "page" as const,
      pages: ["home" as const],
      label: "Third product row",
      helpTip: { text: "A third row of 4 items below the second product row, with its own heading and items." },
      supportsToggle: true,
      defaultEnabled: true,
      reorderable: false,
      fields: [
        { key: "heading", label: "Heading", type: "text" as const, defaultValue: "More to shop", isSample: true },
        {
          key: "productIds",
          label: "Featured items (up to 4)",
          type: "product_multi" as const,
          max: 4,
          photoOverrideKey: "photoOverrides",
          defaultValue: [],
          hint: "Pick up to 4 items and optionally set a photo for this section only. Leave empty to show your newest items automatically.",
        },
      ],
    },
    {
      id: "irl_looks",
      type: "lfb_irl_looks",
      zone: "page" as const,
      pages: ["home" as const],
      label: "Spotted: IRL Looks",
      helpTip: { text: "4 edge-to-edge portrait looks with quick-shop triggers." },
      supportsToggle: true,
      showAllFields: true,
      defaultEnabled: true,
      reorderable: false,
      fields: [
        { key: "heading", label: "Heading", type: "text" as const, defaultValue: "Spotted: IRL Looks You Love", isSample: true },
        { key: "instagramLabel", label: "Instagram link label", type: "text" as const, defaultValue: "Follow us on Instagram @lafamousboutique", isSample: true },
        { key: "instagramUrl", label: "Instagram URL (blank hides link)", type: "url" as const, plainUrl: true, defaultValue: "" },
        { key: "look1Image", label: "Look 1 image", type: "image" as const, defaultValue: `${BASE}/img/shop-the-look/look-1.jpg` },
        { key: "look1Alt", label: "Look 1 description", type: "text" as const, defaultValue: "Black one-shoulder draped mini dress on a city street", isSample: true },
        { key: "look1Link", label: "Look 1 link", type: "url" as const, defaultValue: "" },
        { key: "look2Image", label: "Look 2 image", type: "image" as const, defaultValue: `${BASE}/img/shop-the-look/look-2.jpg` },
        { key: "look2Alt", label: "Look 2 description", type: "text" as const, defaultValue: "Red satin slip dress in a velvet booth", isSample: true },
        { key: "look2Link", label: "Look 2 link", type: "url" as const, defaultValue: "" },
        { key: "look3Image", label: "Look 3 image", type: "image" as const, defaultValue: `${BASE}/img/shop-the-look/look-3.jpg` },
        { key: "look3Alt", label: "Look 3 description", type: "text" as const, defaultValue: "Brown high-neck maxi dress outside a restaurant", isSample: true },
        { key: "look3Link", label: "Look 3 link", type: "url" as const, defaultValue: "" },
        { key: "look4Image", label: "Look 4 image", type: "image" as const, defaultValue: `${BASE}/img/shop-the-look/look-4.jpg` },
        { key: "look4Alt", label: "Look 4 description", type: "text" as const, defaultValue: "Beaded champagne mini dress on a balcony at night", isSample: true },
        { key: "look4Link", label: "Look 4 link", type: "url" as const, defaultValue: "" },
      ],
    },
    {
      id: "cart_page",
      type: "lfb_cart_page",
      zone: "page" as const,
      pages: ["cart" as const],
      label: "Bag page (/cart)",
      helpTip: { text: "Labels shown on the dedicated MY BAG page." },
      supportsToggle: false,
      defaultEnabled: true,
      reorderable: false,
      fields: [
        { key: "heading", label: "Page heading", type: "text" as const, defaultValue: "MY BAG" },
        { key: "emptyHeading", label: "Empty bag heading", type: "text" as const, defaultValue: "Your Bag Is Empty." },
        { key: "emptyBody", label: "Empty bag message", type: "text" as const, defaultValue: "Explore the latest arrivals and find your next look." },
        { key: "continueLabel", label: "Continue shopping label", type: "text" as const, defaultValue: "CONTINUE SHOPPING" },
        { key: "summaryHeading", label: "Summary heading", type: "text" as const, defaultValue: "Order Summary" },
        { key: "checkoutLabel", label: "Checkout button label", type: "text" as const, defaultValue: "PROCEED TO CHECKOUT" },
      ],
    },
    {
      id: "wishlist_page",
      type: "lfb_wishlist_page",
      zone: "page" as const,
      label: "Wishlist page (/wishlist)",
      previewPage: "wishlist",
      helpTip: { text: "Labels shown on the page where buyers see the items they saved with the heart." },
      supportsToggle: false,
      defaultEnabled: true,
      reorderable: false,
      fields: [
        { key: "heading", label: "Page heading", type: "text" as const, defaultValue: "MY WISHLIST" },
        { key: "emptyHeading", label: "Empty wishlist heading", type: "text" as const, defaultValue: "Your Wishlist Is Empty." },
        { key: "emptyBody", label: "Empty wishlist message", type: "text" as const, defaultValue: "Tap the heart on any item to save it here." },
        { key: "continueLabel", label: "Continue shopping label", type: "text" as const, defaultValue: "CONTINUE SHOPPING" },
      ],
    },
    {
      id: "item_page",
      type: "lfb_item_page",
      zone: "page" as const,
      pages: ["product" as const],
      label: "Item page",
      helpTip: { text: "Shared delivery and returns text shown on every item on your stall." },
      supportsToggle: false,
      defaultEnabled: true,
      reorderable: false,
      fields: [
        {
          key: "deliveryReturns",
          label: "Delivery & returns",
          type: "textarea" as const,
          defaultValue: "",
          liveValue: "",
          hint: "Shows under Delivery & Returns on every item on this stall. Leave blank to keep the neutral checkout note.",
        },
      ],
    },
  ];
  const footerSec = laFamousTheme.editableSections.find((s) => s.id === "footer");
  if (footerSec) {
    footerSec.fields.push(
      { key: "showShare", label: "Show Share QR in footer", type: "boolean", defaultValue: true },
      { key: "shareLabel", label: "Share heading", type: "text", defaultValue: "Share this stall" },
      { key: "shareCopyLabel", label: "Copy link label", type: "text", defaultValue: "Copy link" },
      { key: "shareDownloadLabel", label: "Download QR label", type: "text", defaultValue: "Download QR" }
    );
  }
  const footerIdx = laFamousTheme.editableSections.findIndex((s) => s.id === "footer");
  if (footerIdx >= 0) {
    laFamousTheme.editableSections.splice(footerIdx, 0, ...extraSections);
  } else {
    laFamousTheme.editableSections.push(...extraSections);
  }
}

export const theme = laFamousTheme;
export default laFamousTheme;
