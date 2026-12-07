import type { ThemeDefinition } from "@/lib/themes/types";
import {
  createAnnouncementBarSection,
  createHeaderSection,
  createHeroSection,
  createServiceFeaturesSection,
  createCategoryGridSection,
  createFeaturedProductsSection,
  createPromotionalBannerSection,
  createTestimonialsSection,
  createSocialGallerySection,
  createNewsletterSection,
  createFooterSection,
  withFieldDefaults,
} from "@/lib/themes/sectionBuilders";

/**
 * Sable Acre (Premium) — quiet skincare-cabinet editorial theme.
 * Ivory page, Didone serif headings, sand panels, flanked hero, ritual circles,
 * product carousel, scrolling announcement and pill buttons. Defaults come from the signed-off Stage 1 demo.
 */
export const sableacreTheme: ThemeDefinition = {
  code: "sableacre",
  name: "Sable Acre",
  version: 1,
  supportsReviews: true,
  typography: "editorial",
  description:
    "A quiet, editorial theme for skincare, wellness and home-ritual stores: ivory page, Didone serif headings, sand panels, round category tiles, a product carousel and pill buttons.",
  minPlan: "Premium Store",

  productPage: {
    galleryLayout: "thumbs-right",
    optionStyle: "select",
    infoBlockStyle: "accordion",
    infoBlockSurface: "plain",
    infoBlockPanelColor: "",
    infoBlockBulletLayout: "list",
    infoBlockLabels: {
      details: "Details",
      materials: "Ingredients",
      sizeFit: "How to use",
      shippingReturns: "Delivery & returns",
    },
    addToCartLabel: "Add to bag",
    showPriceInButton: false,
    showQuantity: true,
    showBuyNow: true,
    buyNowPrimary: true,
    reviewsPanelStyle: "strip",
    badgeStyle: "pill",
    soldOutStyle: "strike-label",
    trustRowEnabled: true,
    trustRowStyle: "text",
    trustRowItems: [{ label: "UK delivery" }, { label: "Easy returns" }],
    relatedHeading: "You may also like",
    relatedCtaLabel: "Explore all",
    relatedCount: 3,
  },

  cartDrawer: {
    cartType: "drawer",
    title: "Your bag",
    freeDeliveryEnabled: true,
    freeDeliveryThreshold: 75,
    freeDeliveryRemainingMessage: "{amount} away from complimentary UK delivery",
    freeDeliveryUnlockedMessage: "Complimentary UK delivery unlocked",
    orderNoteEnabled: true,
    orderNoteLabel: "Order note",
    upsellEnabled: true,
    upsellMaxItems: 1,
    upsellHeading: "Complete the edit",
    deliveryNoteText: "Delivery calculated at checkout.",
  },

  editableTokens: [
    { key: "background", label: "Page Background", type: "color", defaultValue: "#F9F7EE" },
    { key: "surface", label: "Surface / Panel Background", type: "color", defaultValue: "#D0C4AA" },
    { key: "text", label: "Body Text Color", type: "color", defaultValue: "#2E2620" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#6E6458" },
    { key: "accent", label: "Accent / Button Color", type: "color", defaultValue: "#332A22" },
    { key: "accentText", label: "Accent Text Color", type: "color", defaultValue: "#FFFFFF" },
    { key: "border", label: "Border Color", type: "color", defaultValue: "#DDD3BF" },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Libre Bodoni" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Inter" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "0" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "pill" },
  ],

  editableSections: [
    createAnnouncementBarSection({
      defaultText: "Complimentary UK delivery on orders over £75",
      defaultBg: "#332A22",
      defaultTextColor: "#FFFFFF",
      marquee: true,
      marqueeDefault: false,
      marqueeSecondText: "Easy returns",
    }),

    withFieldDefaults(
      createHeaderSection({
        defaultLogoText: "",
        defaultSticky: false,
        supportsToggle: false,
      }),
      { iconStyle: "text" }
    ),

    withFieldDefaults(
      createHeroSection({
        defaultEyebrow: "The Bathing Cabinet",
        defaultHeading: "A quieter kind of care.",
        defaultSubheading: "Daily care for face and hands.",
        defaultCtaLabel: "Explore skincare →",
        defaultCtaLink: "/collections/all",
        variants: [
          { label: "Flanked (image, text, image)", value: "flanked" },
          { label: "Framed split (inset image)", value: "framed-split" },
          { label: "Split", value: "split" },
          { label: "Centered", value: "centered" },
          { label: "Minimal", value: "minimal" },
        ],
        defaultVariant: "flanked",
      }),
      {
        desktopImage: "/themes/sableacre/hero.webp",
        insetImage: "/themes/sableacre/hero-inset.webp",
        panelColor: "",
        imageSide: "left",
      }
    ),

    withFieldDefaults(
      createServiceFeaturesSection({
        defaultEnabled: false,
        defaults: [
          { title: "UK DELIVERY", subtitle: "" },
          { title: "EASY RETURNS", subtitle: "" },
          { title: "SHOP THE COLLECTION", subtitle: "" },
        ],
      }),
      { style: "strip", stripBgColor: "#D0C4AA" }
    ),

    createCategoryGridSection({
      defaultHeading: "Shop by ritual",
      defaultColumns: "4",
      defaultShape: "square",
      variants: [
        { label: "Circles", value: "circles" },
        { label: "Captions below", value: "captions" },
        { label: "Cards", value: "cards" },
        { label: "Tiles", value: "tiles" },
        { label: "Pills", value: "pills" },
      ],
      defaultVariant: "circles",
    }),

    createPromotionalBannerSection({
      defaultHeading: "The Dune ritual",
      defaultSubheading: "Massage Dune Barrier Cream onto freshly cleansed skin.",
      defaultCtaLabel: "Shop Dune →",
      defaultCtaLink: "/collections/all",
      defaultImage: "/themes/sableacre/editorial.webp",
      defaultPanelColor: "#E9DFCD",
      defaultImageWidth: "wide",
      defaultImageSide: "left",
      variants: [
        { label: "Contained", value: "contained" },
        { label: "Full width", value: "full" },
      ],
      defaultVariant: "contained",
    }),

    withFieldDefaults(
      createFeaturedProductsSection({
        defaultHeading: "Cabinet essentials",
        defaultCtaLabel: "View collection →",
        defaultCtaLink: "/collections/all",
        defaultLimit: 4,
        defaultColumns: "4",
        variants: [
          { label: "Editorial Grid", value: "grid" },
          { label: "Compact Grid", value: "compact" },
        ],
        defaultVariant: "grid",
        extraFields: [
          {
            key: "cardLayout",
            label: "Card Layout",
            type: "select",
            defaultValue: "left",
            options: [
              { label: "Left aligned", value: "left" },
              { label: "Centered", value: "centered" },
            ],
          },
          { key: "carousel", label: "Scrolling Carousel", type: "boolean", defaultValue: false, helpText: "Show products in a swipeable row with arrows." },
          { key: "showArrows", label: "Show Carousel Arrows", type: "boolean", defaultValue: false },
          { key: "quickAddLabel", label: "Quick Add Label", type: "text", defaultValue: "Quick add +" },
        ],
      }),
      { showQuickAdd: true }
    ),

    createTestimonialsSection({
      defaultEnabled: false,
      defaultHeading: "Kind words",
      defaultItems: [
        { quote: "Rich enough for evenings, light enough for mornings.", name: "Sample customer" },
        { quote: "The quietest, most considered routine I own.", name: "Sample customer" },
        { quote: "My skin feels calm for the first time in years.", name: "Sample customer" },
      ],
      variants: [
        { label: "Quotes", value: "quotes" },
        { label: "Cards", value: "cards" },
      ],
      defaultVariant: "quotes",
    }),

    withFieldDefaults(
      createSocialGallerySection({
        defaultEnabled: false,
        defaultHeading: "@sableacre",
        defaultHandle: "Sample handle for the demo.",
        imageCount: 6,
      }),
      {
        image1: "/themes/sableacre/hero.webp",
        image2: "/themes/sableacre/card-1.webp",
        image3: "/themes/sableacre/card-2.webp",
        image4: "/themes/sableacre/category-4.webp",
        image5: "/themes/sableacre/card-4.webp",
        image6: "/themes/sableacre/card-3.webp",
      }
    ),

    createNewsletterSection({
      defaultHeading: "Get collection updates",
      defaultSubheading: "",
      defaultButtonLabel: "Subscribe",
      defaultBg: "#D0C4AA",
      defaultTextColor: "#2E2620",
      variants: [
        { label: "Split with note", value: "split" },
        { label: "Banner", value: "banner" },
        { label: "Card", value: "card" },
      ],
      defaultVariant: "split",
      extraFields: [
        { key: "quote", label: "Editorial Note", type: "textarea", defaultValue: "Creams, oils and cleansers for everyday use.", helpText: "Short brand line shown beside the signup form" },
        { key: "quoteCaption", label: "Editorial Note Caption", type: "text", defaultValue: "" },
        { key: "placeholder", label: "Email Placeholder", type: "text", defaultValue: "Email address" },
      ],
    }),

    withFieldDefaults(
      createFooterSection({
        defaultBrandName: "",
        defaultBrandDescription: "Collection updates\nUnited Kingdom · GBP",
        defaultCopyright: "",
        supportsToggle: false,
        extraFields: [
          {
            key: "linkColumns",
            label: "Link Columns",
            type: "repeater",
            maxItems: 4,
            defaultValue: [
              { heading: "Shop", links: "New arrivals | /collections/all\nAll products | /collections/all" },
              { heading: "Help", links: "Delivery & returns | /delivery-returns\nContact | /contact" },
              { heading: "About", links: "Our story | /about\nPrivacy | /privacy" },
            ],
            itemFields: [
              { key: "heading", label: "Column Heading", type: "text" },
              { key: "links", label: "Links (one per line: Label | /path)", type: "textarea" },
            ],
          },
          { key: "showSocialLinks", label: "Show Social Links", type: "boolean", defaultValue: false },
        ],
      }),
      { style: "columns" }
    ),
  ],

  brandingSpec: {
    logo: {
      recommendedSize: "500 × 200 px",
      maxWidth: 1000,
      maxHeight: 400,
      maxBytesMb: 5,
    },
    hero: {
      recommendedSize: "1458 × 1519 px",
      aspectRatio: "~1:1",
      mobileRecommendedSize: "1080 × 1350 px",
      mobileAspectRatio: "4:5",
    },
    colorPresets: [
      { name: "Ivory & Sand", background: "#F9F7EE", surface: "#D0C4AA", text: "#2E2620", accent: "#332A22", accentText: "#FFFFFF" },
      { name: "Oat", background: "#F6F1E7", surface: "#E3D8C3", text: "#2B2823", accent: "#5B6B4A", accentText: "#FFFFFF" },
      { name: "Mist", background: "#F4F5F2", surface: "#D3D9D2", text: "#222826", accent: "#2F3E3A", accentText: "#FFFFFF" },
    ],
  },
};

export const theme = sableacreTheme;
export default sableacreTheme;
