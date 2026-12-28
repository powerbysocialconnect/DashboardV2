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

/** Photo and words of the contact page. The page's own heading, intro and button win over these. */
const contactPage: ThemeSectionDefinition = {
  id: "contact_words",
  type: "contact_words",
  label: "Contact page",
  description: "The photo and form words on your contact page",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    { key: "image", label: "Photo", type: "image", defaultValue: "/themes/motion/hero.webp", helpText: "Recommended: 2400×1100px landscape, with the subject on the right" },
    { key: "imageAlt", label: "Photo description", type: "text", level: "advanced", defaultValue: "Two women in training sets against a sunlit wall" },
    { key: "title", label: "Heading (used when the page has none)", type: "text", defaultValue: "Contact us" },
    { key: "intro", label: "Line under the heading (used when the page has none)", type: "textarea", defaultValue: "Questions about an item or an order? Send us a message." },
    { key: "nameLabel", label: "Name", type: "text", level: "advanced", defaultValue: "Name" },
    { key: "emailLabel", label: "Email", type: "text", level: "advanced", defaultValue: "Email" },
    { key: "needPlaceholder", label: "Choice box before a choice is made", type: "text", level: "advanced", defaultValue: "Choose one" },
    { key: "messageLabel", label: "Message", type: "text", level: "advanced", defaultValue: "Message" },
    { key: "sendLabel", label: "Send button", type: "text", defaultValue: "Send message" },
    { key: "sendingLabel", label: "Send button while sending", type: "text", level: "advanced", defaultValue: "Sending" },
    { key: "sentText", label: "After sending", type: "text", defaultValue: "Thanks, your message has been sent." },
    { key: "errorText", label: "Sending failed", type: "text", level: "advanced", defaultValue: "Your message could not be sent. Please try again." },
    { key: "detailEmailLabel", label: "Word beside your email address", type: "text", level: "advanced", defaultValue: "Email" },
    { key: "detailPhoneLabel", label: "Word beside your phone number", type: "text", level: "advanced", defaultValue: "Phone" },
    { key: "detailAddressLabel", label: "Word beside your address", type: "text", level: "advanced", defaultValue: "Address" },
  ],
};

/**
 * Motion — "Form Hour" demo. Free tier. Clean activewear storefront:
 * overlay-card hero, sage text strip, three-up product grid, square buttons.
 * Defaults come from the signed-off Stage 1 demo (themes-demo/motion/data.js).
 */
const motionThemeBase: ThemeDefinition = {
  code: "motion",
  name: "Motion",
  version: 1,
  supportsReviews: true,
  supportsWishlist: true,
  description:
    "A crisp activewear theme with a full-bleed hero, floating copy card, sage strip and square buttons.",
  minPlan: "Launch Store",

  editableTokens: [
    { key: "background", label: "Page Background", type: "color", defaultValue: "#FFFFFF" },
    { key: "surface", label: "Surface / Card Background", type: "color", defaultValue: "#EDEDEB" },
    { key: "text", label: "Body Text Color", type: "color", defaultValue: "#1F2421" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#5E6660" },
    { key: "accent", label: "Accent / Button Color", type: "color", defaultValue: "#222724" },
    { key: "accentText", label: "Button Text Color", type: "color", defaultValue: "#FFFFFF" },
    { key: "motion_stripBg", label: "Strip Band Colour", type: "color", defaultValue: "#D6DCD5" },
    { key: "motion_stripText", label: "Strip Text Colour", type: "color" },
    { key: "border", label: "Border Color", type: "color", defaultValue: "#D9D2C8" },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Barlow" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Arimo" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "0" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "solid" },
  ],

  editableSections: [
    createAnnouncementBarSection({
      defaultText: "Welcome to the studio",
      defaultBg: "#222724",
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
        defaultHeading: "Find your own pace.",
        defaultSubheading: "A high-rise training layer with a soft matte finish.",
        defaultCtaLabel: "Shop the edit",
        defaultCtaLink: "/collections/all",
        variants: [
          { label: "Overlay Card", value: "overlay-card" },
          { label: "Split", value: "split" },
          { label: "Centered", value: "centered" },
          { label: "Minimal", value: "minimal" },
        ],
        defaultVariant: "overlay-card",
      }),
      {
        desktopImage: "/themes/motion/hero.webp",
        mobileImage: "/themes/motion/hero-mobile.webp",
        eyebrow: "The Studio Rotation",
        cardPosition: "left",
      }
    ),

    withFieldDefaults(
      createServiceFeaturesSection({
        defaults: [
          { title: "Studio sessions", subtitle: "" },
          { title: "Everyday layers", subtitle: "" },
          { title: "Shop the collection", subtitle: "" },
        ],
      }),
      { style: "strip", separator: "/" }
    ),

    createFeaturedProductsSection({
      defaultHeading: "The Studio Rotation",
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

    // Optional extras — on by default; clients can switch any off.
    createBrandStatementSection({
      defaultEnabled: true,
      defaultHeading: "Made to move with you",
      defaultBody: "Training layers designed for studio sessions and everything after.",
    }),
    createPromoTilesSection({
      defaultEnabled: true,
      defaultTiles: [
        { image: "/themes/motion/card-1.webp", title: "New arrivals", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
        { image: "/themes/motion/card-2.webp", title: "Shop all", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
      ],
    }),
    createNewsletterSection({
      defaultEnabled: true,
      defaultHeading: "Join the studio list",
      defaultSubheading: "New drops and studio notes, straight to your inbox.",
      defaultButtonLabel: "Sign up",
    }),
    withFieldDefaults(
      createSocialGallerySection({
        defaultEnabled: true,
        defaultHeading: "Follow us",
        defaultHandle: "",
        imageCount: 6,
      }),
      {
        image1: "/themes/motion/product-1.webp",
        image2: "/themes/motion/card-2.webp",
        image3: "/themes/motion/hero.webp",
        image4: "/themes/motion/card-3.webp",
        image5: "/themes/motion/card-1.webp",
        image6: "/themes/motion/hero-mobile.webp",
      }
    ),

    contactPage,

    withFieldDefaults(
      createFooterSection({
        defaultBrandName: "",
        defaultBrandDescription: "",
        defaultCopyright: "",
        supportsToggle: false,
        extraFields: [
          { key: "showSocialLinks", label: "Show Social Links", type: "boolean", defaultValue: true },
        ],
      }),
      { style: "minimal" }
    ),
  ],

  productPage: {
    showBreadcrumbs: true,
    galleryLayout: "thumbs-right",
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
    lowStockThreshold: 8,
    lowStockTemplate: "Only {count} left",
    soldOutStyle: "strike-label",
    trustRowEnabled: false,
    trustRowStyle: "text",
    trustRowItems: [],
    showRelatedProducts: true,
    relatedHeading: "Styled in the studio",
    relatedCtaLabel: "Explore all",
    relatedCount: 3,
  },

  cartDrawer: {
    cartType: "drawer",
    title: "Your bag",
    freeDeliveryEnabled: true,
    freeDeliveryThreshold: 0,
    freeDeliveryRemainingMessage: "{amount} away from free delivery",
    freeDeliveryUnlockedMessage: "Free delivery unlocked",
    orderNoteEnabled: false,
    upsellEnabled: true,
    upsellHeading: "Complete the edit",
    upsellSource: "related",
    upsellMaxItems: 2,
    deliveryNoteText: "Delivery calculated at checkout.",
  },

  uiStrings: {
    searchPlaceholder: "Search products",
    addToCart: "Add to bag",
  },

  brandingSpec: {
    logo: {
      recommendedSize: "500 × 120 px",
      maxWidth: 1000,
      maxHeight: 300,
      maxBytesMb: 5,
    },
    hero: {
      recommendedSize: "2880 × 1240 px",
      aspectRatio: "2.3:1",
      mobileRecommendedSize: "1080 × 1350 px",
      mobileAspectRatio: "4:5",
    },
    colorPresets: [
      { name: "Studio White", background: "#FFFFFF", surface: "#EDEDEB", text: "#1F2421", accent: "#222724", accentText: "#FFFFFF" },
      { name: "Sage", background: "#F4F6F3", surface: "#D6DCD5", text: "#1F2421", accent: "#4F6150", accentText: "#FFFFFF" },
      { name: "Stone", background: "#FAF7F2", surface: "#EAE3D8", text: "#2A2622", accent: "#2A2622", accentText: "#FAF7F2" },
      { name: "Night Session", background: "#16191A", surface: "#222724", text: "#EDEDEB", accent: "#D6DCD5", accentText: "#16191A", muted: "#9AA39C", motion_stripBg: "#222724", motion_stripText: "#EDEDEB" },
    ],
  },
};

/** Plain labels, hints and Simple/Advanced levels (lib/themes/editorMetadata.ts). */
export const motionTheme: ThemeDefinition = withEditorMetadata(motionThemeBase);

export const theme = motionTheme;
export default motionTheme;
