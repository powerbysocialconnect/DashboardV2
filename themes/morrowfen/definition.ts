import { withEditorMetadata } from "@/lib/themes/editorMetadata";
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
  createNewsletterSection,
  createFooterSection,
  withFieldDefaults,
} from "@/lib/themes/sectionBuilders";

/**
 * Morrow Fen (Pro) — slow-wardrobe editorial theme.
 * Terracotta framed hero with an inset image, sage panels, serif headings and
 * square buttons. Defaults come from the signed-off Stage 1 demo.
 */
const morrowfenThemeBase: ThemeDefinition = {
  code: "morrowfen",
  name: "Morrow Fen",
  version: 1,
  supportsReviews: true,
  supportsWishlist: true,
  typography: "editorial",
  description:
    "A warm, editorial theme for slow-fashion and lifestyle stores: terracotta framed hero, sage panels, serif headings and square buttons.",
  minPlan: "Pro Store",

  productPage: {
    galleryLayout: "thumbs-below",
    optionStyle: "select",
    infoBlockStyle: "tabs",
    infoBlockSurface: "panel",
    infoBlockPanelColor: "#C0CAB6",
    infoBlockBulletLayout: "inline",
    infoBlockLabels: {
      details: "Details",
      materials: "Materials",
      sizeFit: "Size & fit",
      shippingReturns: "Shipping",
    },
    addToCartLabel: "Add to bag",
    showPriceInButton: true,
    showQuantity: true,
    showBuyNow: false,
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
    { key: "background", label: "Page Background", type: "color", defaultValue: "#F6F2E9" },
    { key: "surface", label: "Surface / Panel Background", type: "color", defaultValue: "#C0CAB6" },
    { key: "text", label: "Body Text Color", type: "color", defaultValue: "#2B251E" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#6B6258" },
    { key: "accent", label: "Accent / Button Color", type: "color", defaultValue: "#2E2820" },
    { key: "accentText", label: "Accent Text Color", type: "color", defaultValue: "#FFFFFF" },
    { key: "border", label: "Border Color", type: "color", defaultValue: "#CFC8B9" },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Source Serif 4" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Inter" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "0" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "solid" },
  ],

  editableSections: [
    createAnnouncementBarSection({
      defaultText: "Free delivery on qualifying orders",
      defaultBg: "#2E2820",
      defaultTextColor: "#FFFFFF",
    }),

    withFieldDefaults(
      createHeaderSection({ account: true, wishlist: true,
        defaultLogoText: "",
        defaultSticky: false,
        supportsToggle: false,
      }),
      { iconStyle: "text" }
    ),

    withFieldDefaults(
      createHeroSection({
        defaultEyebrow: "The Slow Wardrobe",
        defaultHeading: "Ease into the everyday.",
        defaultSubheading: "Linen layers in clay, sage and stone.",
        defaultCtaLabel: "Explore the collection",
        defaultCtaLink: "/collections/all",
        variants: [
          { label: "Framed split (inset image)", value: "framed-split" },
          { label: "Split", value: "split" },
          { label: "Centered", value: "centered" },
          { label: "Minimal", value: "minimal" },
        ],
        defaultVariant: "framed-split",
      }),
      {
        desktopImage: "/themes/morrowfen/hero.webp",
        insetImage: "/themes/morrowfen/hero-inset.webp",
        panelColor: "#A05442",
        imageSide: "left",
      }
    ),

    withFieldDefaults(
      createServiceFeaturesSection({
        defaultEnabled: true,
        defaults: [
          { title: "UK DELIVERY", subtitle: "" },
          { title: "EASY RETURNS", subtitle: "" },
          { title: "SHOP THE COLLECTION", subtitle: "" },
        ],
      }),
      { style: "strip", stripBgColor: "#C0CAB6" }
    ),

    createCategoryGridSection({
      defaultHeading: "Shop by category",
      defaultColumns: "3",
      defaultShape: "landscape",
      variants: [
        { label: "Captions below", value: "captions" },
        { label: "Cards", value: "cards" },
        { label: "Tiles", value: "tiles" },
        { label: "Pills", value: "pills" },
      ],
      defaultVariant: "captions",
    }),

    withFieldDefaults(
      createFeaturedProductsSection({
        defaultHeading: "Pieces to live in",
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
          { key: "quickAddLabel", label: "Quick Add Label", type: "text", defaultValue: "Quick add +" },
        ],
      }),
      { showQuickAdd: true }
    ),

    createPromotionalBannerSection({
      defaultHeading: "Light layers for cooler mornings",
      defaultSubheading: "Start with the Field Day Jacket.",
      defaultCtaLabel: "Shop layers →",
      defaultCtaLink: "/collections/all",
      defaultImage: "/themes/morrowfen/editorial.webp",
      defaultPanelColor: "#C0CAB6",
      defaultImageWidth: "narrow",
      variants: [
        { label: "Contained", value: "contained" },
        { label: "Full width", value: "full" },
      ],
      defaultVariant: "contained",
    }),

    createTestimonialsSection({
      defaultEnabled: true,
      defaultHeading: "Kind words",
      variants: [
        { label: "Quotes", value: "quotes" },
        { label: "Cards", value: "cards" },
      ],
      defaultVariant: "quotes",
    }),

    createNewsletterSection({
      defaultHeading: "Get collection updates",
      defaultSubheading: "",
      defaultButtonLabel: "Subscribe",
      defaultBg: "#C0CAB6",
      defaultTextColor: "#2B251E",
      variants: [
        { label: "Split with note", value: "split" },
        { label: "Banner", value: "banner" },
        { label: "Card", value: "card" },
      ],
      defaultVariant: "split",
      extraFields: [
        { key: "quote", label: "Editorial Note", type: "textarea", defaultValue: "Natural textures, relaxed cuts and earthy tones.", helpText: "Short brand line shown beside the signup form" },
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
          { key: "showSocialLinks", label: "Show Social Links", type: "boolean", defaultValue: true },
        ],
      }),
      { style: "columns" }
    ),
  ],

  uiStrings: {
    searchPlaceholder: "Search products",
  },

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
      { name: "Terracotta & Sage", background: "#F6F2E9", surface: "#C0CAB6", text: "#2B251E", accent: "#2E2820", accentText: "#FFFFFF" },
      { name: "Dune", background: "#FAF6EF", surface: "#E9DFCD", text: "#2B251E", accent: "#6F7A5C", accentText: "#FFFFFF" },
      { name: "Slate Linen", background: "#F2F3F0", surface: "#D5DAD3", text: "#1F2421", accent: "#3C4A44", accentText: "#FFFFFF" },
    ],
  },
};

/** Plain labels, hints and Simple/Advanced levels (lib/themes/editorMetadata.ts). */
export const morrowfenTheme: ThemeDefinition = withEditorMetadata(morrowfenThemeBase);

export const theme = morrowfenTheme;
export default morrowfenTheme;
