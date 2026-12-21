import { withEditorMetadata } from "@/lib/themes/editorMetadata";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";
import {
  createAnnouncementBarSection,
  createFooterSection,
  createHeaderSection,
  createNewsletterSection,
} from "@/lib/themes/sectionBuilders";

const IMG = "/themes/it-girl";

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

function withField(
  section: ThemeSectionDefinition,
  field: ThemeFieldDefinition
): ThemeSectionDefinition {
  return {
    ...section,
    fields: [...section.fields.filter((f) => f.key !== field.key), field],
  };
}

const heroSection: ThemeSectionDefinition = {
  id: "it_girl_hero",
  type: "it_girl_hero",
  label: "Polaroid Hero Collage",
  description: "Full-width blush hero with a centre portrait, tilted Polaroid prints, script + serif headline and button",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    { key: "centerImage", label: "Centre Photo", type: "image", isSample: true, defaultValue: `${IMG}/hero/center.jpg` },
    { key: "centerAlt", label: "Centre Photo Description (alt text)", type: "text", isSample: true, defaultValue: "Model wearing a blush satin one-shoulder mini dress" },
    { key: "script", label: "Script Word", type: "text", isDemo: true, isSample: true, liveValue: "", defaultValue: "the" },
    { key: "headline", label: "Headline", type: "text", isDemo: true, isSample: true, liveValue: "New collection", defaultValue: "BLUSH EDIT" },
    { key: "subline", label: "Short Text", type: "text", isDemo: true, isSample: true, liveValue: "", defaultValue: "Dresses, heels and bags for getting dressed up." },
    { key: "ctaLabel", label: "Button Label", type: "text", buttonColour: true, isDemo: true, isSample: true, liveValue: "Shop all", defaultValue: "SHOP NEW ARRIVALS" },
    { key: "ctaHref", label: "Button Link", type: "url", defaultValue: "/collections/all" },
    {
      key: "prints",
      label: "Corner Polaroid Prints",
      type: "repeater",
      maxItems: 4,
      isDemo: true,
      isSample: true,
      defaultValue: [
        { image: `${IMG}/hero/print-1.jpg`, alt: "Blush satin mini dress with scarf detail", slot: "tl", rotate: -4 },
        { image: `${IMG}/hero/print-2.jpg`, alt: "Satin blush heels on draped fabric", slot: "bl", rotate: 4 },
        { image: `${IMG}/hero/print-3.jpg`, alt: "Deep burgundy structured handbag", slot: "tr", rotate: 4 },
        { image: `${IMG}/hero/print-4.jpg`, alt: "Ruffled blush mini dress profile", slot: "br", rotate: -4 },
      ],
      itemFields: [
        { key: "image", label: "Photo", type: "image", defaultValue: "" },
        { key: "alt", label: "Photo Description", type: "text", defaultValue: "" },
        {
          key: "slot",
          label: "Corner Position",
          type: "select",
          defaultValue: "tl",
          options: [
            { label: "Top Left", value: "tl" },
            { label: "Bottom Left", value: "bl" },
            { label: "Top Right", value: "tr" },
            { label: "Bottom Right", value: "br" },
          ],
        },
        { key: "rotate", label: "Tilt Angle (-4 to 4)", type: "number", defaultValue: -4 },
      ],
    },
  ],
};

const categoriesSection: ThemeSectionDefinition = {
  id: "it_girl_categories",
  type: "it_girl_categories",
  label: "Shop Our Categories",
  description: "Four tilted Polaroid tiles linking to your main collections",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    { key: "script", label: "Italic Lead Word", type: "text", isDemo: true, isSample: true, liveValue: "", defaultValue: "Shop" },
    { key: "headline", label: "Headline", type: "text", isDemo: true, isSample: true, liveValue: "Shop by collection", defaultValue: "OUR CATEGORIES" },
    {
      key: "items",
      label: "Category Polaroids",
      type: "repeater",
      maxItems: 8,
      isDemo: true,
      isSample: true,
      defaultValue: [
        { label: "Dresses", image: `${IMG}/categories/dresses.jpg`, alt: "Rose satin corset midi dress", href: "/collections/dresses", rotate: -2 },
        { label: "Heels", image: `${IMG}/categories/heels.jpg`, alt: "Metallic pink strappy stiletto heels", href: "/collections/heels", rotate: 2 },
        { label: "Bags", image: `${IMG}/categories/bags.jpg`, alt: "Blush structured shoulder bag", href: "/collections/bags", rotate: -2 },
        { label: "Occasionwear", image: `${IMG}/categories/occasionwear.jpg`, alt: "Black satin cowl-neck evening dress", href: "/collections/occasionwear", rotate: 2 },
      ],
      itemFields: [
        { key: "label", label: "Caption", type: "text", defaultValue: "" },
        { key: "image", label: "Photo", type: "image", defaultValue: "" },
        { key: "alt", label: "Photo Description", type: "text", defaultValue: "" },
        { key: "href", label: "Link", type: "url", defaultValue: "/collections/all" },
        { key: "rotate", label: "Tilt Angle (-4 to 4)", type: "number", defaultValue: -2 },
      ],
    },
  ],
};

function makeProductRowSection(id: string, label: string, headline: string, liveHeadline: string, defaultLimit = 4): ThemeSectionDefinition {
  return {
    id,
    type: id,
    label,
    description: "Ruled Bodoni Moda heading with a 4-column product grid, wishlist hearts and square swatches",
    supportsToggle: true,
    defaultEnabled: true,
    reorderable: true,
    fields: [
      { key: "headline", label: "Headline", type: "text", isDemo: true, isSample: true, liveValue: liveHeadline, defaultValue: headline },
      { key: "viewAllLabel", label: "View All Label", type: "text", defaultValue: "View all" },
      { key: "viewAllHref", label: "View All Link", type: "url", defaultValue: "/collections/all" },
      {
        key: "productIds",
        label: "Products",
        type: "product_multi",
        defaultValue: [],
        hint: "Pick and order products. Leave empty to show your newest ones.",
      },
      { key: "limit", label: "Number of Products", type: "number", defaultValue: defaultLimit },
      { key: "showWishlist", label: "Show Wishlist Heart", type: "boolean", defaultValue: true },
      { key: "showSwatches", label: "Show Square Colour Swatch", type: "boolean", defaultValue: true },
    ],
  };
}

const featureBannerSection: ThemeSectionDefinition = {
  id: "it_girl_feature_banner",
  type: "it_girl_feature_banner",
  label: "Feature Banner (After Five)",
  description: "Split 49/51 banner with a wide-crop photo on the left and script + serif copy on the right",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    { key: "image", label: "Photo", type: "image", isSample: true, defaultValue: `${IMG}/feature/party.jpg` },
    { key: "alt", label: "Photo Description", type: "text", isSample: true, defaultValue: "Two friends wearing burgundy and blush satin dresses holding champagne coupes" },
    { key: "script", label: "Script Line", type: "text", isDemo: true, isSample: true, liveValue: "", defaultValue: "made for plans" },
    { key: "headline", label: "Headline", type: "text", isDemo: true, isSample: true, liveValue: "", defaultValue: "AFTER FIVE" },
    { key: "subline", label: "Short Text", type: "text", isDemo: true, isSample: true, liveValue: "", defaultValue: "A little satin for wherever the night takes you." },
    { key: "ctaLabel", label: "Button Label", type: "text", buttonColour: true, isDemo: true, isSample: true, liveValue: "", defaultValue: "SHOP OCCASIONWEAR" },
    { key: "ctaHref", label: "Button Link", type: "url", isDemo: true, isSample: true, liveValue: "/collections/all", defaultValue: "/collections/occasionwear" },
  ],
};

const shopTheLookSection: ThemeSectionDefinition = {
  id: "it_girl_shop_the_look",
  type: "it_girl_shop_the_look",
  label: "Shop the Look Strip",
  description: "Five tilted Polaroid tiles in a row on desktop, sideways scroll on phones",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    { key: "headline", label: "Headline", type: "text", isDemo: true, isSample: true, liveValue: "", defaultValue: "SHOP THE LOOK" },
    {
      key: "items",
      label: "Look Polaroids",
      type: "repeater",
      maxItems: 8,
      isDemo: true,
      isSample: true,
      defaultValue: [
        { label: "Satin details", image: `${IMG}/shop-the-look/satin.jpg`, alt: "Rolled burgundy satin fabric and scissors", href: "/collections/all", rotate: -3 },
        { label: "Ribbon heels", image: `${IMG}/shop-the-look/ribbons.jpg`, alt: "Rose satin ribbon tie heels", href: "/collections/heels", rotate: 2 },
        { label: "Ivory bags", image: `${IMG}/shop-the-look/ivory.jpg`, alt: "Ivory top-handle bag on velvet chair", href: "/collections/bags", rotate: -2 },
        { label: "Black satin", image: `${IMG}/shop-the-look/noir.jpg`, alt: "Black satin evening dress", href: "/collections/dresses", rotate: 3 },
        { label: "Gold hoops", image: `${IMG}/shop-the-look/gold.jpg`, alt: "Chunky gold hoop earrings on blush silk", href: "/collections/all", rotate: -3 },
      ],
      itemFields: [
        { key: "label", label: "Caption", type: "text", defaultValue: "" },
        { key: "image", label: "Photo", type: "image", defaultValue: "" },
        { key: "alt", label: "Photo Description", type: "text", defaultValue: "" },
        { key: "href", label: "Link", type: "url", defaultValue: "/collections/all" },
        { key: "rotate", label: "Tilt Angle (-4 to 4)", type: "number", defaultValue: -2 },
      ],
    },
  ],
};

const storySection: ThemeSectionDefinition = {
  id: "it_girl_story",
  type: "it_girl_story",
  label: "Our Story",
  description: "Heading, short story copy and outline button alongside a tilted Polaroid photo",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    { key: "headline", label: "Headline", type: "text", defaultValue: "OUR STORY" },
    { key: "body", label: "Story Copy", type: "textarea", isDemo: true, isSample: true, liveValue: "", defaultValue: "We love an excuse to get dressed up. It Girl brings together the dress, the shoes and the bag that finishes the look." },
    { key: "ctaLabel", label: "Button Label", type: "text", buttonColour: true, isDemo: true, isSample: true, liveValue: "", defaultValue: "ABOUT IT GIRL" },
    { key: "ctaHref", label: "Button Link", type: "url", isDemo: true, isSample: true, liveValue: "/", defaultValue: "/pages/about" },
    { key: "image", label: "Photo", type: "image", isSample: true, defaultValue: `${IMG}/story/dressing-room.jpg` },
    { key: "alt", label: "Photo Description", type: "text", isSample: true, defaultValue: "Two friends laughing while browsing satin dresses in a dressing room" },
    { key: "rotate", label: "Tilt Angle (-4 to 4)", type: "number", defaultValue: 3 },
  ],
};

/**
 * It Girl — Free Store theme with a blush-pink Polaroid boutique aesthetic.
 * Every homepage section, header, phone menu and footer is editable.
 * Free plan rules: "Made with PixeoCommerce" footer link, no reviews/stars, no pay-later, no fake urgency, 2px max radius.
 */
const itGirlThemeBase: ThemeDefinition = {
  code: "it-girl",
  name: "It Girl",
  version: 1,
  supportsReviews: false,
  supportsWishlist: true,
  description:
    "A blush-pink Polaroid boutique Free Store theme for dresses, heels, bags and occasionwear.",
  minPlan: "Launch Store",

  productPage: {
    showBreadcrumbs: true,
    galleryLayout: "grid",
    optionStyle: "buttons",
    infoBlockStyle: "accordion",
    infoBlockSurface: "plain",
    addToCartLabel: "Add to bag",
    showPriceInButton: false,
    showQuantity: false,
    showBuyNow: false,
    trustRowEnabled: false,
    trustRowStyle: "text",
    trustRowItems: [],
    showRelatedProducts: true,
    relatedHeading: "You may also like",
    relatedCtaLabel: "",
    relatedCount: 4,
    infoBlockLabels: {
      details: "Details",
      materials: "Fabric & fit",
      sizeFit: "Care",
      shippingReturns: "Delivery & returns",
    },
  },

  cartDrawer: {
    cartType: "drawer",
    title: "Your bag",
    freeDeliveryEnabled: false,
    freeDeliveryThreshold: 0,
    freeDeliveryRemainingMessage: "{amount} away from free delivery",
    freeDeliveryUnlockedMessage: "Free delivery unlocked",
    orderNoteEnabled: false,
    orderNoteLabel: "Order note",
    upsellEnabled: false,
    upsellHeading: "You may also like",
    upsellSource: "related",
    upsellMaxItems: 0,
    deliveryNoteText: "Delivery options are shown before Stripe checkout.",
  },

  editableTokens: [
    { key: "background", label: "Page Background", type: "color", defaultValue: "#F6D9DE" },
    { key: "surface", label: "Paper / Card Background", type: "color", defaultValue: "#FFF9F8" },
    { key: "text", label: "Ink Text Color", type: "color", defaultValue: "#39212B" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#62454E" },
    { key: "accent", label: "Accent Color", type: "color", defaultValue: "#78364D" },
    { key: "accentText", label: "Accent Text Color", type: "color", defaultValue: "#FFFFFF" },
    { key: "border", label: "Rule / Border Color", type: "color", defaultValue: "#D7AAB5" },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Bodoni Moda" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Inter" },
    { key: "labelFont", label: "Script Font", type: "font", defaultValue: "Mrs Saint Delafield" },
    { key: "radius", label: "Corner Radius (px, max 2)", type: "text", defaultValue: "2" },
    {
      key: "buttonStyle",
      label: "Button Style",
      type: "select",
      defaultValue: "solid",
      options: [
        { label: "Solid", value: "solid" },
        { label: "Outline", value: "outline" },
      ],
    },
  ],

  editableSections: [
    withDefaults(
      createAnnouncementBarSection({ defaultText: "Explore the occasion edit" }),
      {}
    ),

    withField(
      withField(
        withDefaults(
          createHeaderSection({ wishlist: true, defaultLogoText: "It Girl", defaultSticky: false, supportsToggle: false }),
          { iconStyle: "icons" }
        ),
        { key: "wordmarkImage", label: "Default Wordmark Image", type: "image", isSample: true, defaultValue: `${IMG}/header/it-girl-wordmark.svg` }
      ),
      { key: "searchPlaceholder", label: "Search Field Placeholder", type: "text", isDemo: true, isSample: true, liveValue: "Search", defaultValue: "Search dresses, heels, bags..." }
    ),

    heroSection,
    categoriesSection,
    makeProductRowSection("it_girl_new_arrivals", "New Arrivals", "NEW ARRIVALS", "Latest products", 4),
    featureBannerSection,
    makeProductRowSection("it_girl_best_sellers", "Best Sellers", "BEST SELLERS", "Shop all", 4),
    shopTheLookSection,
    storySection,

    createNewsletterSection({
      defaultHeading: "JOIN THE LIST",
      defaultSubheading: "New arrivals and styling notes by email.",
      defaultButtonLabel: "SIGN UP",
      defaultBg: "#F2CED4",
      defaultTextColor: "#39212B",
      extraFields: [
        { key: "inputLabel", label: "Email Label", type: "text", isSample: true, defaultValue: "Email address" },
        { key: "placeholder", label: "Email Placeholder", type: "text", defaultValue: "" },
      ],
    }),

    withDefaults(
      createFooterSection({
        defaultBrandName: "It Girl",
        defaultBrandDescription: "Dresses, heels and bags for getting dressed up.",
        defaultCopyright: "",
        supportsToggle: false,
        extraFields: [
          { key: "wordmarkReverse", label: "Footer Reverse Wordmark", type: "image", isSample: true, defaultValue: `${IMG}/footer/it-girl-wordmark-reverse.svg` },
          { key: "paymentText", label: "Payment Notice", type: "text", isSample: true, defaultValue: "Secure checkout by Stripe" },
          { key: "showSocialLinks", label: "Show Social Links", type: "boolean", defaultValue: true },
          {
            key: "linkColumns",
            label: "Link Columns",
            type: "repeater",
            maxItems: 4,
            isDemo: true,
            isSample: true,
            helpText: "One link per line as: Label | /link",
            defaultValue: [
              { title: "Shop", links: "Dresses | /collections/dresses\nHeels | /collections/heels\nBags | /collections/bags\nOccasionwear | /collections/occasionwear" },
              { title: "Help", links: "Contact | /pages/contact\nDelivery & returns | /pages/delivery" },
              { title: "About", links: "Our story | /pages/about\nPrivacy policy | /pages/privacy\nTerms | /pages/terms" },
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
  ].map((s) => {
    if (s.type === "announcement_bar") {
      return {
        ...s,
        fields: s.fields.map((f) =>
          f.key === "text" ? { ...f, isDemo: true, isSample: true, liveValue: "" } : f
        ),
      };
    }
    if (s.type === "newsletter") {
      return {
        ...s,
        fields: s.fields.map((f) => {
          if (f.key === "heading") return { ...f, isDemo: true, isSample: true, liveValue: "News from us" };
          if (f.key === "subheading") return { ...f, isDemo: true, isSample: true, liveValue: "Get new arrivals by email." };
          if (f.key === "buttonLabel") return { ...f, isDemo: true, isSample: true, liveValue: "Subscribe" };
          return f;
        }),
      };
    }
    if (s.type === "header") {
      return {
        ...s,
        fields: s.fields.map((f) =>
          f.key === "logoText" ? { ...f, isDemo: true, isSample: true, liveValue: "" } : f
        ),
      };
    }
    if (s.type === "footer") {
      return {
        ...s,
        fields: s.fields.map((f) => {
          if (f.key === "brandName") return { ...f, isDemo: true, isSample: true, liveValue: "" };
          if (f.key === "brandDescription") return { ...f, isDemo: true, isSample: true, liveValue: "" };
          return f;
        }),
      };
    }
    return s;
  }),

  uiStrings: {
    searchPlaceholder: "Search dresses, heels, bags...",
    addToCart: "Add to bag",
  },

  brandingSpec: {
    logo: { recommendedSize: "500 × 120 px", maxWidth: 1000, maxHeight: 400, maxBytesMb: 5 },
    hero: {
      recommendedSize: "1920 × 1180 px",
      aspectRatio: "16:10",
      mobileRecommendedSize: "1080 × 1000 px",
      mobileAspectRatio: "1:1",
    },
    colorPresets: [
      { name: "Blush Edit", background: "#F6D9DE", surface: "#FFF9F8", text: "#39212B", accent: "#78364D", accentText: "#FFFFFF" },
      { name: "Rose Water", background: "#F4E1E4", surface: "#FFFFFF", text: "#362029", accent: "#6F3246", accentText: "#FFFFFF" },
      { name: "Pearl Satin", background: "#F7EFEA", surface: "#FFFCFA", text: "#312428", accent: "#5C3643", accentText: "#FFFFFF" },
    ],
  },
};

export const itGirlTheme: ThemeDefinition = withEditorMetadata(itGirlThemeBase);
export const theme = itGirlTheme;
export default itGirlTheme;
