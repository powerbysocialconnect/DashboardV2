import { withEditorMetadata } from "@/lib/themes/editorMetadata";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";
import {
  createAnnouncementBarSection,
  createHeaderSection,
  createHeroSection,
  createServiceFeaturesSection,
  createLogoCloudSection,
  createPromoTilesSection,
  createFeaturedProductsSection,
  createNewsletterSection,
  createSocialGallerySection,
  createFooterSection,
} from "@/lib/themes/sectionBuilders";

const IMG = "/themes/rosethimble";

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

/** Add an optional field to a section's field list. */
function withField(section: ThemeSectionDefinition, field: ThemeFieldDefinition): ThemeSectionDefinition {
  return { ...section, fields: [...section.fields.filter((f) => f.key !== field.key), field] };
}

/** Editorial image + text banner (no builder exists for this section yet). */
const imageTextSection: ThemeSectionDefinition = {
  id: "image_text",
  type: "image_text",
  label: "Image with Text",
  description: "Image beside a heading, short text and a button",
  supportsToggle: true,
  defaultEnabled: true,
  fields: [
    {
      key: "variant",
      label: "Layout style",
      type: "select",
      defaultValue: "banner",
      options: [
        { label: "Banner", value: "banner" },
        { label: "Stacked", value: "stacked" },
      ],
    },
    { key: "image", label: "Image", type: "image", defaultValue: `${IMG}/editorial.jpg` },
    { key: "imageAlt", label: "Image Description (alt text)", type: "text", defaultValue: "Smoothing serum onto cheek" },
    {
      key: "imagePosition",
      label: "Image Side",
      type: "select",
      defaultValue: "left",
      options: [
        { label: "Left", value: "left" },
        { label: "Right", value: "right" },
      ],
    },
    { key: "heading", label: "Heading", type: "text", defaultValue: "The evening routine" },
    { key: "body", label: "Text", type: "textarea", defaultValue: "Simple favourites chosen for your daily routine." },
    { key: "ctaLabel", label: "Button Label", type: "text", buttonColour: true, defaultValue: "Shop the ritual →" },
    { key: "ctaLink", label: "Button Link", type: "url", defaultValue: "/collections/all" },
  ],
};

/**
 * Rosethimble Theme — soft, editorial skincare theme (blob hero, italic serif headings).
 * Defaults come from the signed-off Rosethimble demo; all copy, images and links are editable.
 */
/** Overrides editable-field defaults on a shared section (merchant can still toggle them). */
function withFieldDefaults<T extends { fields: any[] }>(section: T, defaults: Record<string, unknown>): T {
  return {
    ...section,
    fields: section.fields.map((f) =>
      f.key in defaults ? { ...f, defaultValue: defaults[f.key] } : f
    ),
  };
}

const rosethimbleThemeBase: ThemeDefinition = {
  code: "rosethimble",
  name: "Rosethimble",
  version: 1,
  supportsReviews: true,
  supportsWishlist: true,
  description:
    "A soft, rose-toned skincare theme with a blob hero panel, italic serif headings and landscape product cards.",
  minPlan: "Premium Store",

  productPage: {
    showBreadcrumbs: true,
    galleryLayout: "grid",
    optionStyle: "select",
    infoBlockStyle: "tabs",
    infoBlockSurface: "panel",
    addToCartLabel: "Add to bag",
    showPriceInButton: false,
    showQuantity: true,
    showBuyNow: false,
    trustRowEnabled: false,
    trustRowStyle: "text",
    trustRowItems: [],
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
    freeDeliveryThreshold: 0,
    freeDeliveryRemainingMessage: "{amount} away from free delivery",
    freeDeliveryUnlockedMessage: "Free delivery unlocked",
    orderNoteEnabled: true,
    orderNoteLabel: "Order note",
    upsellEnabled: true,
    upsellHeading: "Complete the edit",
    upsellSource: "related",
    upsellMaxItems: 1,
    deliveryNoteText: "Delivery calculated at checkout.",
  },

  editableTokens: [
    { key: "background", label: "Page Background", type: "color", defaultValue: "#FDF6F3" },
    { key: "surface", label: "Surface / Card Background", type: "color", defaultValue: "#EFCFC6" },
    { key: "text", label: "Body Text Color", type: "color", defaultValue: "#4A2624" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#7A5652" },
    { key: "accent", label: "Accent Color", type: "color", defaultValue: "#5A2E2C" },
    { key: "accentText", label: "Accent Text Color", type: "color", defaultValue: "#FDF6F3" },
    {
      key: "border",
      label: "Border Color",
      type: "color",
      defaultValue: "color-mix(in srgb, var(--pc-text) 22%, transparent)",
    },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Gelasio" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Inter" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "0" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "pill" },
  ],

  editableSections: [
    createAnnouncementBarSection({ defaultText: "Welcome to the ritual" }),

    withDefaults(
      createHeaderSection({ account: true, wishlist: true, defaultLogoText: "", defaultSticky: true, supportsToggle: false }),
      { iconStyle: "text" }
    ),

    withDefaults(
      createHeroSection({
        defaultHeading: "A softer start.",
        defaultSubheading: "Thoughtful essentials for every day.",
        defaultCtaLabel: "Shop skincare →",
        defaultCtaLink: "/collections/all",
        variants: [
          { label: "Blob panel", value: "blob" },
          { label: "Split", value: "split" },
          { label: "Centered", value: "centered" },
          { label: "Minimal", value: "minimal" },
        ],
        defaultVariant: "blob",
      }),
      {
        desktopImage: `${IMG}/hero.jpg`,
        mobileImage: `${IMG}/hero.jpg`,
        eyebrow: "The Daily Ritual",
      }
    ),

    withField(
      withDefaults(
        createServiceFeaturesSection({
          defaults: [
            { title: "Cleanse", subtitle: "" },
            { title: "Hydrate", subtitle: "" },
            { title: "Gentle", subtitle: "" },
            { title: "Moisturise", subtitle: "" },
          ],
        }),
        { style: "strip", stripBgColor: "#5A2E2C", separator: "" }
      ),
      { key: "stripTextColor", label: "Strip Text Color", type: "color", defaultValue: "#FDF6F3" }
    ),

    withField(
      withVariant(
        withEyebrow(
          createPromoTilesSection({
            defaultTiles: [
              { image: `${IMG}/cat1.jpg`, title: "Cleanse →", buttonLabel: "", buttonLink: "/collections/all" },
              { image: `${IMG}/cat2.jpg`, title: "Treat →", buttonLabel: "", buttonLink: "/collections/all" },
              { image: `${IMG}/cat3.jpg`, title: "Moisturise →", buttonLabel: "", buttonLink: "/collections/all" },
              { image: `${IMG}/cat4.jpg`, title: "Find your routine →", buttonLabel: "", buttonLink: "/collections/all" },
            ],
          })
        ),
        [
          { label: "Image with caption below (4 across)", value: "caption-below" },
          { label: "Caption cards (3 across)", value: "caption-card" },
          { label: "Large tiles (2 across)", value: "tiles" },
        ],
        "caption-below"
      ),
      { key: "heading", label: "Section Heading", type: "text", defaultValue: "Shop by step" }
    ),

    withFieldDefaults(createFeaturedProductsSection({
      defaultHeading: "The Daily Ritual",
      defaultCtaLabel: "View collection →",
      defaultCtaLink: "/collections/all",
      defaultLimit: 4,
      defaultColumns: "4",
      variants: [
        { label: "Landscape cards", value: "landscape" },
        { label: "Editorial Grid", value: "grid" },
        { label: "Compact Grid", value: "compact" },
      ],
      defaultVariant: "landscape",
    }), { showQuickAdd: true, showSaleBadge: true }),

    imageTextSection,

    createLogoCloudSection({ defaultEnabled: true, defaultHeading: "As Seen In" }),

    withDefaults(
      createSocialGallerySection({
        defaultEnabled: true,
        defaultHeading: "Follow Us",
        defaultHandle: "",
        imageCount: 6,
      }),
      {
        image1: `${IMG}/model1.jpg`,
        image2: `${IMG}/serum.jpg`,
        image3: `${IMG}/model2.jpg`,
        image4: `${IMG}/cream.jpg`,
        image5: `${IMG}/serum2.jpg`,
        image6: `${IMG}/balm.jpg`,
      }
    ),

    createNewsletterSection({
      defaultHeading: "Get collection updates",
      defaultSubheading: "",
      defaultButtonLabel: "Subscribe",
      defaultBg: "#D9A59C",
      defaultTextColor: "",
      variants: [
        { label: "Split", value: "split" },
        { label: "Banner", value: "banner" },
      ],
      defaultVariant: "split",
      extraFields: [
        { key: "quote", label: "Quote", type: "textarea", defaultValue: "A simple routine for mornings and evenings." },
        { key: "placeholder", label: "Email Field Placeholder", type: "text", defaultValue: "Email address" },
      ],
    }),

    withDefaults(
      createFooterSection({
        defaultBrandName: "",
        defaultBrandDescription: "Collection updates\nUnited Kingdom · GBP",
        defaultCopyright: "",
        supportsToggle: false,
        extraFields: [
          { key: "backgroundColor", label: "Footer Background", type: "color", defaultValue: "#D9A59C" },
          { key: "showSocialLinks", label: "Show Social Links", type: "boolean", defaultValue: true },
          {
            key: "linkColumns",
            label: "Link Columns (Columns style)",
            type: "repeater",
            maxItems: 4,
            helpText: "One link per line as: Label | /link",
            defaultValue: [
              { title: "Shop", links: "New arrivals | /collections/all\nAll products | /collections/all" },
              { title: "Help", links: "" },
              { title: "About", links: "" },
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
    addToCart: "Add to bag",
  },

  brandingSpec: {
    logo: { recommendedSize: "500 × 200 px", maxWidth: 1000, maxHeight: 400, maxBytesMb: 5 },
    hero: {
      recommendedSize: "2880 × 996 px",
      aspectRatio: "2.9:1",
      mobileRecommendedSize: "1080 × 1350 px",
      mobileAspectRatio: "4:5",
    },
    colorPresets: [
      { name: "Rose Milk", background: "#FDF6F3", surface: "#EFCFC6", text: "#4A2624", accent: "#5A2E2C", accentText: "#FDF6F3" },
      { name: "Clay", background: "#F8F1EC", surface: "#E6CDBF", text: "#3B2620", accent: "#8A4B3A", accentText: "#FFFFFF" },
      { name: "Sage Linen", background: "#F3F5F1", surface: "#DDE5D8", text: "#1F2A1D", accent: "#4F6B49", accentText: "#FFFFFF" },
      { name: "Oat", background: "#FAF6EE", surface: "#EDE3D1", text: "#2B2620", accent: "#2B2620", accentText: "#FAF6EE" },
    ],
  },
};

/** Plain labels, hints and Simple/Advanced levels (lib/themes/editorMetadata.ts). */
export const rosethimbleTheme: ThemeDefinition = withEditorMetadata(rosethimbleThemeBase);

export const theme = rosethimbleTheme;
export default rosethimbleTheme;
