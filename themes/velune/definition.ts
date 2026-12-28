import { withEditorMetadata } from "@/lib/themes/editorMetadata";
import type { ThemeDefinition, ThemeSectionDefinition } from "@/lib/themes/types";
import {
  createAnnouncementBarSection,
  createHeaderSection,
  createHeroSection,
  createServiceFeaturesSection,
  createFeaturedProductsSection,
  createPromoTilesSection,
  createBrandStatementSection,
  createNewsletterSection,
  createSocialGallerySection,
  createFooterSection,
} from "@/lib/themes/sectionBuilders";
import { SAMPLE_FOOTER_LINE } from "@/lib/themes/footerLine";

/** Sets default values on fields a builder already declares (image paths, select defaults). */
function withFieldDefaults(
  section: ThemeSectionDefinition,
  defaults: Record<string, unknown>
): ThemeSectionDefinition {
  return {
    ...section,
    fields: section.fields.map((f) =>
      f.key in defaults ? { ...f, defaultValue: defaults[f.key] } : f
    ),
  };
}

/**
 * Velune — "Velune Strand" demo. Free tier. Soft lilac hair & beauty storefront:
 * split hero, lilac text strip, three-up product grid, pill buttons, serif headings.
 * Defaults come from the signed-off Stage 1 demo (themes-demo/velune/data.js).
 */
const veluneThemeBase: ThemeDefinition = {
  code: "velune",
  name: "Velune",
  version: 1,
  supportsReviews: true,
  supportsWishlist: true,
  description:
    "A soft lilac beauty theme with a split hero, serif headings, lilac strip and pill buttons.",
  minPlan: "Launch Store",

  editableTokens: [
    { key: "background", label: "Page Background", type: "color", defaultValue: "#F7F3F9" },
    { key: "surface", label: "Surface / Card Background", type: "color", defaultValue: "#E3D3F2" },
    { key: "text", label: "Body Text Color", type: "color", defaultValue: "#2A1A35" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#6B5A75" },
    { key: "accent", label: "Accent / Button Color", type: "color", defaultValue: "#331E40" },
    { key: "accentText", label: "Button Text Color", type: "color", defaultValue: "#FFFFFF" },
    { key: "border", label: "Border Color", type: "color", defaultValue: "#CFC8D4" },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Gelasio" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Arimo" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "0" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "pill" },
  ],

  editableSections: [
    createAnnouncementBarSection({
      defaultEnabled: true,
      defaultText: "New seasonal edit available now",
      defaultBg: "#331E40",
      defaultTextColor: "#FFFFFF",
    }),

    withFieldDefaults(
      createHeaderSection({ account: true, wishlist: true,
        defaultLogoText: "",
        defaultSticky: true,
        supportsToggle: false,
        extraFields: [
          { key: "searchLabel", label: "Search Link Label", type: "text", defaultValue: "Search" },
          { key: "bagLabel", label: "Bag Link Label", type: "text", defaultValue: "Bag" },
        ],
      }),
      { iconStyle: "text" }
    ),

    withFieldDefaults(
      createHeroSection({
        defaultHeading: "New season collection.",
        defaultSubheading: "Explore our latest arrivals and signature pieces.",
        defaultCtaLabel: "Shop the edit",
        defaultCtaLink: "/collections/all",
        variants: [
          { label: "Split", value: "split" },
          { label: "Overlay Card", value: "overlay-card" },
          { label: "Centered", value: "centered" },
          { label: "Minimal", value: "minimal" },
        ],
        defaultVariant: "split",
      }),
      {
        desktopImage: "/themes/velune/hero.webp",
        eyebrow: "The Texture Edit",
        imageSide: "right",
        panelColor: "#E3D3F2",
      }
    ),

    withFieldDefaults(
      createServiceFeaturesSection({
        defaultEnabled: true,
        defaults: [
          { title: "Curated edit", subtitle: "" },
          { title: "New arrivals", subtitle: "" },
          { title: "Shop the collection", subtitle: "" },
        ],
      }),
      { style: "strip", stripBgColor: "#B898CC", separator: "/" }
    ),

    createFeaturedProductsSection({
      defaultHeading: "The Texture Edit",
      defaultCtaLabel: "Explore all →",
      defaultCtaLink: "/collections/all",
      defaultLimit: 3,
      defaultColumns: "3",
      variants: [
        { label: "Grid", value: "grid" },
        { label: "Compact Grid", value: "compact" },
      ],
      defaultVariant: "compact",
    }),

    // Optional extras — off by default until the owner adds real content.
    createBrandStatementSection({
      defaultEnabled: true,
      defaultHeading: "Our story",
      defaultBody: "Thoughtfully chosen essentials designed for everyday use.",
    }),
    createPromoTilesSection({
      defaultEnabled: false,
      defaultTiles: [
        { image: "/themes/velune/card-1.webp", title: "New arrivals", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
        { image: "/themes/velune/card-2.webp", title: "Shop all", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
      ],
    }),
    createNewsletterSection({
      defaultEnabled: false,
      defaultHeading: "Join the Velune list",
      defaultSubheading: "New textures and care notes, straight to your inbox.",
      defaultButtonLabel: "Sign up",
    }),
    createSocialGallerySection({
      defaultEnabled: false,
      defaultHeading: "Worn by you",
      defaultHandle: "",
      imageCount: 6,
    }),

    withFieldDefaults(
      createFooterSection({
        defaultBrandName: "",
        defaultBrandDescription: SAMPLE_FOOTER_LINE,
        defaultCopyright: "",
        supportsToggle: false,
        extraFields: [
          {
            key: "linkColumns",
            label: "Link Columns",
            type: "repeater",
            maxItems: 4,
            defaultValue: [
              { heading: "Shop", links: "New arrivals | /collections/all?sort=newest\nAll products | /collections/all" },
              { heading: "Help", links: "Your bag | /cart\nWishlist | /wishlist\nDelivery & returns | /delivery-returns\nContact | /contact" },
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
    addToCart: "Add to bag",
  },

  productPage: {
    showBreadcrumbs: true,
    galleryLayout: "thumbs-left",
    optionStyle: "buttons",
    infoBlockStyle: "accordion",
    infoBlockSurface: "plain",
    infoBlockLabels: {
      details: "Details & care",
      materials: "Materials",
      sizeFit: "Size & fit",
      shippingReturns: "Delivery & returns",
    },
    addToCartLabel: "Add to bag",
    showPriceInButton: true,
    showQuantity: false,
    showBuyNow: false,
    showLowStockNote: true,
    lowStockThreshold: 5,
    lowStockTemplate: "Only {count} left",
    soldOutStyle: "strike-label",
    trustRowEnabled: false,
    trustRowStyle: "text",
    trustRowItems: [],
    showRelatedProducts: true,
    relatedHeading: "You may also like",
    relatedCtaLabel: "Explore all",
    relatedCount: 3,
  },

  cartDrawer: {
    cartType: "drawer",
    title: "Your bag",
    freeDeliveryEnabled: true,
    freeDeliveryThreshold: 0,
    freeDeliveryRemainingMessage: "{amount} away from complimentary delivery",
    freeDeliveryUnlockedMessage: "Complimentary delivery unlocked",
    orderNoteEnabled: false,
    upsellEnabled: true,
    upsellHeading: "Complete the edit",
    upsellSource: "related",
    upsellMaxItems: 2,
    deliveryNoteText: "Delivery calculated at checkout.",
  },

  brandingSpec: {
    logo: {
      recommendedSize: "500 × 120 px",
      maxWidth: 1000,
      maxHeight: 300,
      maxBytesMb: 5,
    },
    hero: {
      recommendedSize: "1440 × 1200 px",
      aspectRatio: "6:5",
      mobileRecommendedSize: "1080 × 1350 px",
      mobileAspectRatio: "4:5",
    },
    colorPresets: [
      { name: "Lilac", background: "#F7F3F9", surface: "#E3D3F2", text: "#2A1A35", accent: "#331E40", accentText: "#FFFFFF" },
      { name: "Blush", background: "#FBF5F4", surface: "#F1DEDA", text: "#2E1C1A", accent: "#7A3E3A", accentText: "#FFFFFF" },
      { name: "Honey", background: "#FBF7F0", surface: "#EEDFC6", text: "#2B2116", accent: "#2B2116", accentText: "#FBF7F0" },
      { name: "Plum Night", background: "#1E1226", surface: "#331E40", text: "#F7F3F9", accent: "#E3D3F2", accentText: "#1E1226" },
    ],
  },
};

/** Plain labels, hints and Simple/Advanced levels (lib/themes/editorMetadata.ts). */
export const veluneTheme: ThemeDefinition = withEditorMetadata(veluneThemeBase);

export const theme = veluneTheme;
export default veluneTheme;
