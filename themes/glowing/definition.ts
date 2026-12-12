import { withEditorMetadata } from "@/lib/themes/editorMetadata";
import type { ThemeDefinition, ThemeSectionDefinition } from "@/lib/themes/types";
import {
  createAnnouncementBarSection,
  createHeaderSection,
  createHeroSection,
  createBrandStatementSection,
  createServiceFeaturesSection,
  createLogoCloudSection,
  createPromoTilesSection,
  createFeaturedProductsSection,
  createNewsletterSection,
  createSocialGallerySection,
  createFooterSection,
} from "@/lib/themes/sectionBuilders";

const IMG = "/themes/glowing";

/** Override field defaults on a builder section without touching the shared builders. */
function withDefaults(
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

/** Allow the service strip to use the left-aligned "columns" style. */
function withColumnsStyle(section: ThemeSectionDefinition): ThemeSectionDefinition {
  return {
    ...section,
    fields: section.fields.map((f) =>
      f.key === "style"
        ? { ...f, options: [{ label: "Columns (left-aligned)", value: "columns" }, ...(f.options ?? [])] }
        : f
    ),
  };
}

/** Prepend a "Layout style" select to a section whose builder has no variant support. */
function withVariant(
  section: ThemeSectionDefinition,
  options: { label: string; value: string }[],
  defaultValue: string
): ThemeSectionDefinition {
  return {
    ...section,
    fields: [
      { key: "variant", label: "Layout style", type: "select", defaultValue, options },
      ...section.fields.filter((f) => f.key !== "variant"),
    ],
  };
}

/** Add an editable eyebrow line to each promo tile. */
function withEyebrow(section: ThemeSectionDefinition): ThemeSectionDefinition {
  return {
    ...section,
    fields: section.fields.map((f) =>
      f.key === "tiles"
        ? {
            ...f,
            itemFields: [
              { key: "image", label: "Tile Image", type: "image" as const },
              { key: "eyebrow", label: "Small Label", type: "text" as const },
              ...(f.itemFields ?? []).filter((i) => i.key !== "image"),
            ],
          }
        : f
    ),
  };
}

/**
 * Glowing Theme — editorial skincare & lifestyle theme.
 * Fully token-driven with currency-neutral defaults. Defaults come from the
 * signed-off Aurelle demo (demo-data.json); all copy, images and links are editable.
 */
const glowingThemeBase: ThemeDefinition = {
  code: "glowing",
  name: "Glowing",
  version: 4,
  supportsReviews: true,
  supportsWishlist: true,
  description:
    "An elegant, editorial theme with warm tones, serif typography, and soft rounded cards.",
  minPlan: "Pro Store",

  productPage: {
    showBreadcrumbs: false,
    galleryLayout: "thumbs-left",
    optionStyle: "buttons",
    infoBlockStyle: "accordion",
    addToCartLabel: "Add to bag",
    showPriceInButton: false,
    showQuantity: true,
    showBuyNow: true,
    trustRowEnabled: true,
    trustRowStyle: "text",
    trustRowItems: [
      { label: "Free delivery on qualifying orders" },
      { label: "Easy returns" },
    ],
    showRelatedProducts: true,
    relatedHeading: "You may also like",
    relatedCtaLabel: "View all",
    relatedCount: 3,
    infoBlockLabels: {
      details: "Details",
      materials: "Ingredients",
      sizeFit: "How to use",
      shippingReturns: "Delivery & returns",
    },
  },

  cartDrawer: {
    cartType: "drawer",
    title: "Your bag",
    freeDeliveryEnabled: true,
    freeDeliveryThreshold: 60,
    freeDeliveryRemainingMessage: "{amount} away from free delivery",
    freeDeliveryUnlockedMessage: "Free delivery unlocked",
    orderNoteEnabled: true,
    orderNoteLabel: "Order note",
    upsellEnabled: true,
    upsellHeading: "Complete the ritual",
    upsellSource: "related",
    upsellMaxItems: 1,
    deliveryNoteText: "Delivery calculated at checkout.",
  },

  editableTokens: [
    { key: "background", label: "Page Background", type: "color", defaultValue: "#F5F1EB" },
    { key: "surface", label: "Surface / Card Background", type: "color", defaultValue: "#EDE8E0" },
    { key: "text", label: "Body Text Color", type: "color", defaultValue: "#111111" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#6B655E" },
    { key: "accent", label: "Accent Color", type: "color", defaultValue: "#C8B28A" },
    { key: "accentText", label: "Accent Text Color", type: "color", defaultValue: "#111111" },
    {
      key: "border",
      label: "Border Color",
      type: "color",
      defaultValue: "color-mix(in srgb, var(--pc-text) 10%, transparent)",
    },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Cormorant Garamond" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Inter" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "16" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "pill" },
  ],

  editableSections: [
    createAnnouncementBarSection({
      defaultText: "Free delivery on qualifying orders",
      defaultBg: "#111111",
      defaultTextColor: "#FFFFFF",
    }),

    createHeaderSection({ wishlist: true,
      defaultLogoText: "",
      defaultSticky: true,
      supportsToggle: false,
    }),

    withDefaults(
      createHeroSection({
        defaultHeading: "Glow, gently.",
        defaultSubheading: "Golden skincare for a luminous, lasting finish.",
        defaultCtaLabel: "Shop the ritual",
        defaultCtaLink: "/collections/all",
        variants: [
          { label: "Split", value: "split" },
          { label: "Centered", value: "centered" },
          { label: "Minimal", value: "minimal" },
        ],
        defaultVariant: "split",
      }),
      { desktopImage: `${IMG}/hero.jpg`, mobileImage: `${IMG}/hero.jpg` }
    ),

    createBrandStatementSection({
      defaultHeading: "Skin that looks lit from within.",
      defaultBody:
        "Small-batch formulas, honest ingredients, and a routine that takes minutes.",
    }),

    withColumnsStyle(withDefaults(
      createServiceFeaturesSection({
        defaults: [
          { title: "Free delivery", subtitle: "On qualifying orders" },
          { title: "Fast dispatch", subtitle: "Tracked shipping" },
          { title: "Quality checked", subtitle: "Small-batch care" },
          { title: "Dedicated support", subtitle: "Here to help" },
        ],
      }),
      { style: "columns" }
    )),

    createFeaturedProductsSection({
      defaultHeading: "The Edit",
      defaultCtaLabel: "View all →",
      defaultCtaLink: "/collections/all",
      defaultLimit: 4,
      defaultColumns: "4",
      variants: [
        { label: "Editorial Grid", value: "grid" },
        { label: "Compact Grid", value: "compact" },
      ],
      defaultVariant: "grid",
    }),

    withVariant(
      withEyebrow(
      createPromoTilesSection({
        defaultTiles: [
          { image: `${IMG}/lifestyle.jpg`, title: "Brighten", buttonLabel: "", buttonLink: "/collections/all" },
          { image: `${IMG}/social-3.jpg`, title: "Restore", buttonLabel: "", buttonLink: "/collections/all" },
          { image: `${IMG}/product-4.jpg`, title: "The Ritual Set", buttonLabel: "", buttonLink: "/collections/all" },
        ].map((t, i) => ({
          ...t,
          eyebrow: ["The morning ritual", "The evening ritual", "Gifting"][i],
        })) as any,
      })
      ),
      [
        { label: "Caption cards (3 across)", value: "caption-card" },
        { label: "Large tiles (2 across)", value: "tiles" },
      ],
      "caption-card"
    ),

    createLogoCloudSection({
      defaultEnabled: true,
      defaultHeading: "As Seen In",
    }),

    withVariant(
    withDefaults(
      createSocialGallerySection({
        defaultEnabled: true,
        defaultHeading: "Glow with us",
        defaultHandle: "",
        imageCount: 6,
      }),
      {
        image1: `${IMG}/social-1.jpg`,
        image2: `${IMG}/social-2.jpg`,
        image3: `${IMG}/social-3.jpg`,
        image4: `${IMG}/social-4.jpg`,
        image5: `${IMG}/social-5.jpg`,
        image6: `${IMG}/social-6.jpg`,
      }
    ),
    [
      { label: "Editorial", value: "editorial" },
      { label: "Classic", value: "classic" },
    ],
    "editorial"
    ),

    createNewsletterSection({
      defaultHeading: "Join the glow list",
      defaultSubheading: "Sign up for new arrivals and store updates.",
      defaultButtonLabel: "Subscribe",
      // Dark band: the gold accent button measured 1.69:1 on the light surface (needs 3:1).
      defaultBg: "#111111",
      defaultTextColor: "#FFFFFF",
      variants: [
        { label: "Split", value: "split" },
        { label: "Banner", value: "banner" },
      ],
      defaultVariant: "split",
      extraFields: [
        { key: "placeholder", label: "Email Field Placeholder", type: "text", defaultValue: "Email address" },
      ],
    }),

    withDefaults(
      createFooterSection({
        defaultBrandName: "",
        defaultBrandDescription: "",
        defaultCopyright: "",
        supportsToggle: false,
        extraFields: [
          { key: "showSocialLinks", label: "Show Social Links", type: "boolean", defaultValue: true },
          {
            key: "linkColumns",
            label: "Link Columns (Columns style)",
            type: "repeater",
            maxItems: 4,
            helpText: "One link per line as: Label | /link",
            defaultValue: [
              { title: "Shop", links: "New arrivals | /collections/all\nAll products | /collections/all" },
              { title: "Help", links: "Delivery & returns | /shipping\nContact | /contact" },
              { title: "Legal", links: "Privacy | /privacy\nTerms | /terms" },
            ],
            itemFields: [
              { key: "title", label: "Column Title", type: "text" },
              { key: "links", label: "Links", type: "textarea" },
            ],
          },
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
      recommendedSize: "1920 × 800 px",
      aspectRatio: "2.4:1",
      mobileRecommendedSize: "1080 × 1350 px",
      mobileAspectRatio: "4:5",
    },
    colorPresets: [
      { name: "Warm Cream", background: "#F5F1EB", surface: "#EDE8E0", text: "#111111", accent: "#C8B28A", accentText: "#111111" },
      { name: "Rose Clay", background: "#FAF4F2", surface: "#F2E6E2", text: "#241917", accent: "#B87A6D", accentText: "#FFFFFF" },
      { name: "Sage Linen", background: "#F3F5F1", surface: "#E6EBE2", text: "#192018", accent: "#6F8268", accentText: "#FFFFFF" },
      { name: "Espresso", background: "#1C1815", surface: "#26211D", text: "#F5F1EB", accent: "#C8B28A", accentText: "#1C1815" },
      { name: "Ivory Gold", background: "#FFFDF9", surface: "#F6F1E7", text: "#1A1815", accent: "#A68952", accentText: "#FFFFFF" },
      { name: "Oatmeal", background: "#F4EFE6", surface: "#EAE2D3", text: "#1F1D1A", accent: "#1F1D1A", accentText: "#F4EFE6" },
    ],
  },
};

/** Plain labels, hints and Simple/Advanced levels (lib/themes/editorMetadata.ts). */
export const glowingTheme: ThemeDefinition = withEditorMetadata(glowingThemeBase);

export const theme = glowingTheme;
export default glowingTheme;
