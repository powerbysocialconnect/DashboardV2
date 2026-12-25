import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";
import { withEditorMetadata } from "@/lib/themes/editorMetadata";
import { createAnnouncementBarSection, createFooterSection, createHeaderSection } from "@/lib/themes/sectionBuilders";

const IMG = "/themes/onyx-row";

type Extra = Partial<ThemeFieldDefinition>;
const text = (key: string, label: string, defaultValue = "", extra: Extra = {}): ThemeFieldDefinition =>
  ({ key, label, type: "text", defaultValue, ...extra }) as ThemeFieldDefinition;
const area = (key: string, label: string, defaultValue = "", extra: Extra = {}) =>
  text(key, label, defaultValue, { type: "textarea", ...extra });
const url = (key: string, label: string, defaultValue = "") => text(key, label, defaultValue, { type: "url" });
const image = (key: string, label: string, defaultValue = "", hint?: string) =>
  text(key, label, defaultValue, { type: "image", ...(hint ? { hint } : {}) });
const toggle = (key: string, label: string, defaultValue: boolean): ThemeFieldDefinition =>
  ({ key, label, type: "boolean", defaultValue }) as ThemeFieldDefinition;
const number = (key: string, label: string, defaultValue: number): ThemeFieldDefinition =>
  ({ key, label, type: "number", defaultValue }) as ThemeFieldDefinition;
const select = (key: string, label: string, defaultValue: string, options: [string, string][]): ThemeFieldDefinition =>
  ({ key, label, type: "select", defaultValue, options: options.map(([value, name]) => ({ value, label: name })) }) as ThemeFieldDefinition;
const sample = { isSample: true } as Extra;
/** Demo words: a live website never shows the untouched default. */
const demo = { isDemo: true, liveValue: "" } as Extra;

function section(
  type: string,
  label: string,
  fields: ThemeFieldDefinition[],
  extra: Partial<ThemeSectionDefinition> = {}
): ThemeSectionDefinition {
  return { id: type, type, label, supportsToggle: true, defaultEnabled: true, supportsSectionColours: false, pages: ["home"], fields, ...extra };
}

const productSource = (title: string): ThemeFieldDefinition[] => [
  text("title", "Heading", title),
  select("source", "Which products", "newest", [
    ["newest", "Newest products"],
    ["category", "From one category"],
    ["manual", "Products I choose"],
  ]),
  text("categoryId", "Category", "", { type: "category_pick", visibleWhen: { field: "source", equals: "category" } }),
  text("products", "Chosen products", "", { type: "product_multi", defaultValue: [], visibleWhen: { field: "source", equals: "manual" } }),
  number("limit", "How many to show", 4),
];

const onyxRowThemeBase: ThemeDefinition = {
  code: "onyx-row",
  name: "Onyx Row",
  version: 1,
  supportsReviews: true,
  supportsWishlist: true,
  description: "A sharp black and lilac store for hair, wigs and beauty, with tall headlines and square product cards.",
  minPlan: "Launch Store",

  productPage: {
    showBreadcrumbs: true,
    galleryLayout: "grid",
    optionStyle: "buttons",
    infoBlockStyle: "accordion",
    infoBlockSurface: "plain",
    addToCartLabel: "Add to bag",
    showPriceInButton: false,
    showQuantity: true,
    showBuyNow: true,
    trustRowEnabled: false,
    trustRowStyle: "text",
    trustRowItems: [],
    showRelatedProducts: true,
    relatedHeading: "Complete the look",
    relatedCtaLabel: "Shop all",
    relatedCount: 4,
    infoBlockLabels: { details: "Hair details", materials: "Care", sizeFit: "Length guide", shippingReturns: "Delivery and returns" },
  },

  cartDrawer: {
    cartType: "drawer",
    title: "Your bag",
    freeDeliveryEnabled: true,
    // Preview only: a live bag uses the store's own free delivery rate or saved amount.
    freeDeliveryThreshold: 90,
    freeDeliveryRemainingMessage: "Add {amount} more for free delivery",
    freeDeliveryUnlockedMessage: "You\u2019ve unlocked free delivery",
    orderNoteEnabled: false,
    orderNoteLabel: "Order note",
    upsellEnabled: true,
    upsellHeading: "Complete your bag",
    upsellSource: "related",
    upsellMaxItems: 1,
    deliveryNoteText: "",
  },

  // Real, editable pages behind the Help and About links, made when the theme is applied.
  starterPages: ["Delivery", "Return Policy", "Contact", "About", "Privacy Policy"],
  publishStarterPages: true,

  editableTokens: [
    { key: "background", label: "Page background", type: "color", defaultValue: "#FFFFFF" },
    { key: "surface", label: "Soft panel colour", type: "color", defaultValue: "#F5F3FA" },
    { key: "text", label: "Text and dark bands", type: "color", defaultValue: "#080809" },
    { key: "muted", label: "Quiet text", type: "color", defaultValue: "#5C5661" },
    { key: "accent", label: "Buttons", type: "color", defaultValue: "#080809" },
    { key: "accentText", label: "Button text", type: "color", defaultValue: "#FFFFFF" },
    { key: "border", label: "Lines", type: "color", defaultValue: "#D9D4DD" },
    { key: "headingFont", label: "Heading font", type: "font", defaultValue: "Anton" },
    { key: "bodyFont", label: "Body font", type: "font", defaultValue: "Manrope" },
    { key: "labelFont", label: "Logo script font", type: "font", defaultValue: "Great Vibes" },
    { key: "radius", label: "Corner radius (px)", type: "text", defaultValue: "0" },
    { key: "buttonStyle", label: "Button style", type: "select", defaultValue: "solid", options: [{ label: "Solid", value: "solid" }, { label: "Outline", value: "outline" }] },
  ],

  editableSections: [
    // Off by default: the design's own strip sits under the banner.
    createAnnouncementBarSection({ defaultEnabled: false }),

    createHeaderSection({
      defaultLogoText: "Onyx Row",
      defaultSticky: true,
      wishlist: true,
      extraFields: [
        toggle("showSearch", "Show search", true),
        text("searchLabel", "Search button words", "Search"),
        toggle("showAccount", "Show account icon", true),
        url("accountLink", "Account opens (empty uses the buyer account page)"),
        text("accountLabel", "Account words", "Account"),
        text("menuLabel", "Menu button words", "Menu"),
        text("bagLabel", "Bag button words", "Open bag"),
      ],
    }),

    section("onyx_hero", "Main banner", [
      image("image", "Banner photo", `${IMG}/hero.webp`, "Wide photo, subject on the left."),
      image("imageMobile", "Phone photo (optional)"),
      text("imageAlt", "Photo description", "Model with long glossy black hair and a leather jacket, hair falling across one eye", sample),
      select("imagePosition", "Phone crop", "20% 58%", [["20% 58%", "Face on the left"], ["center", "Centre"], ["center top", "Top"]]),
      text("eyebrow", "Small line above the heading", "The finish is in the details"),
      text("heading", "Heading", "Good hair hits"),
      text("buttonLabel", "Button words", "Shop the collection"),
      url("buttonUrl", "Button opens", "/collections/all"),
    ]),

    section("onyx_strip", "Announcement strip", [
      text("text", "Message", "Free delivery on orders over £90", { ...demo, liveValue: "The new collection" }), // pc-allow: sample demo offer, live stores show neutral words
      url("url", "Link (optional)"),
      toggle("animate", "Scroll the message", true),
      number("speed", "Seconds for one loop", 60),
    ]),

    section("onyx_tiles", "Category tiles", [
      {
        key: "items",
        label: "Tiles",
        type: "repeater",
        maxItems: 6,
        // A live website keeps the tiles; only the untouched sample names change.
        isDemo: true,
        itemFields: [
          text("categoryId", "Category", "", { type: "category_pick" }),
          text("title", "Name on the tile", "", { isDemo: true, liveValue: "Shop all" }),
          text("buttonLabel", "Words under the name", "Shop now"),
          text("label", "Label below the tile", "", { isDemo: true, liveValue: "Shop all" }),
          select("style", "Tile colour", "pale", [["pale", "Pale"], ["dark", "Dark"]]),
          image("image", "Photo (optional)"),
          url("url", "Link (when no category is chosen)", "/collections/all"),
        ],
        defaultValue: [
          { title: "All Bundles", buttonLabel: "Shop now", label: "All Bundles", style: "pale", image: "", url: "/collections/all" },
          { title: "Frontals + Closures", buttonLabel: "Shop now", label: "Frontals + Closures", style: "dark", image: "", url: "/collections/all" },
          { title: "HD Lace Wigs", buttonLabel: "Shop now", label: "HD Lace Wigs", style: "pale", image: "", url: "/collections/all" },
        ],
      } as ThemeFieldDefinition,
    ]),

    section("onyx_triptych", "Three portraits", [
      image("image1", "Left photo", `${IMG}/banner-1.webp`),
      text("alt1", "Left photo description", "Model with waves of hair, eyes closed, in a leather jacket", sample),
      image("image2", "Middle photo", `${IMG}/banner-2.webp`),
      text("alt2", "Middle photo description", "Model with curly hair laughing, looking up", sample),
      image("image3", "Right photo", `${IMG}/banner-3.webp`),
      text("alt3", "Right photo description", "Model with straight glossy hair in a black blazer", sample),
      text("heading", "Headline under the photos", "Hair that moves with you"),
      url("headingUrl", "Headline opens (optional)"),
    ]),

    section("onyx_products", "Product row", productSource("")),

    section("onyx_social", "Social banner", [
      image("image", "Photo", `${IMG}/social-model.webp`),
      text("imageAlt", "Photo description", "Model in a black roll-neck top with hair pulled back, in profile", sample),
      text("heading", "Heading", "Follow us"),
      text("subtext", "Line under the heading", "On Instagram", demo),
      text("handle", "Your handle", "@onyxrowhair", demo),
      url("handleUrl", "Handle opens"),
    ]),

    section("latest_posts", "Latest posts", [
      text("title", "Heading", "Latest posts"),
      text("linkLabel", "Link words", "Read the blog"),
      select("order", "Which posts", "newest", [["newest", "Newest first"], ["chosen", "Posts I choose"]]),
      number("limit", "How many", 3),
      text("chosen", "Chosen posts", "", { type: "post_multi", defaultValue: [], visibleWhen: { field: "order", equals: "chosen" } }),
    ]),

    section("onyx_mailing", "Mailing list", [
      text("eyebrow", "Small line", "Be first to hear about new drops"),
      text("heading", "Heading", "Get on the list"),
      text("emailLabel", "Email box words", "Email address"),
      text("buttonLabel", "Button words", "Sign up"),
      text("errorText", "Wrong email message", "Please enter a valid email address."),
      url("newsletterAction", "Sign-up address from your email service"),
      text("newsletterFieldName", "Email field name", "email", { level: "advanced" } as Extra),
    ]),

    createFooterSection({
      defaultBrandName: "Onyx Row",
      defaultCopyright: "© {year} {store name}",
      extraFields: [
        {
          key: "links",
          label: "Footer links",
          type: "repeater",
          maxItems: 15,
          itemFields: [text("column", "Column heading", "", sample), text("label", "Link words", "", sample), url("url", "Opens")],
          defaultValue: [
            { column: "Shop", label: "Bundles", url: "/collections/all" },
            { column: "Shop", label: "Lace wigs", url: "/collections/all" },
            { column: "Help", label: "Delivery", url: "/delivery" },
            { column: "Help", label: "Returns", url: "/return-policy" },
            { column: "About", label: "Our story", url: "/about" },
            { column: "About", label: "Contact", url: "/contact" },
          ],
        } as ThemeFieldDefinition,
        toggle("showPaymentLogos", "Show card logos", true),
        text("paymentLabel", "Card logos description", "Cards accepted"),
        {
          key: "paymentLogos",
          label: "Card logos",
          type: "repeater",
          maxItems: 6,
          itemFields: [image("image", "Logo"), text("name", "Card name", "", sample)],
          defaultValue: [
            { image: `${IMG}/pay-visa.webp`, name: "Visa" },
            { image: `${IMG}/pay-mastercard.webp`, name: "Mastercard" },
          ],
        } as ThemeFieldDefinition,
      ],
    }),

    section("onyx_product", "Product details", [
      toggle("showBreadcrumbs", "Show the page path at the top", true),
      toggle("showThumbs", "Phone: show small photos", true),
      toggle("showPhotoCount", "Phone: show the photo count", true),
      text("swipeLabel", "Phone: swipe hint", "Swipe"),
      toggle("showPair", "Computer: show two extra photos", true),
      toggle("showLengthGuide", "Show the length guide link", true),
      text("lengthGuideLabel", "Length guide words", "Length guide"),
      text("quantityLabel", "Quantity words", "Quantity"),
      text("addLabel", "Add button words", "Add to bag"),
      toggle("showBuyNow", "Show Buy now", true),
      text("buyNowLabel", "Buy now words", "Buy now"),
      text("soldOutLabel", "Sold out words", "Sold out"),
    ], { pages: ["product"], supportsToggle: false, reorderable: false }),

    section("onyx_details", "Product drop-downs", [
      {
        key: "rows",
        label: "Drop-downs",
        type: "repeater",
        maxItems: 6,
        // A live website keeps the rows; the untouched sample text is never shown.
        isDemo: true,
        itemFields: [
          text("rowTitle", "Title", "", sample),
          select("rowSource", "Text comes from", "text", [
            ["text", "Written here"],
            ["details", "The product's details"],
            ["size", "The product's size guide"],
            ["materials", "The product's materials and care"],
            ["shipping", "The product's delivery and returns"],
          ]),
          area("rowText", "Text (used when the product has none)", "", demo),
          toggle("rowOpen", "Open to start with", false),
        ],
        defaultValue: [
          { rowTitle: "Hair details", rowSource: "details", rowText: "Sample text. Say what the hair is, how it is finished and what comes in the box.", rowOpen: false },
          { rowTitle: "Length guide", rowSource: "size", rowText: "Sample text. Lengths are measured from the root to the tip with the hair pulled straight.", rowOpen: false },
          { rowTitle: "Care", rowSource: "materials", rowText: "Sample text. Wash gently, use little heat and store it brushed.", rowOpen: false },
          { rowTitle: "Delivery and returns", rowSource: "shipping", rowText: "Sample text. Add your delivery times, prices and returns rules here.", rowOpen: false },
        ],
      } as ThemeFieldDefinition,
    ], { pages: ["product"], reorderable: false }),

    section("onyx_sticky", "Phone buy bar", [
      toggle("showOnPhone", "Show on phones", true),
      text("buttonLabel", "Button words", "Add to bag"),
    ], { pages: ["product"], reorderable: false }),

    section("onyx_finish", "Finish banner", [
      image("image", "Photo", `${IMG}/detail-finish.webp`),
      text("imageAlt", "Photo description", "Close view of glossy hair against a leather jacket", sample),
      text("heading", "Heading", "The finish makes the look"),
      toggle("showProductName", "Show the product name under the heading", true),
      text("subtext", "Extra line", "Natural black", demo),
    ], { pages: ["product"], reorderable: false }),

    section("onyx_pairings", "Complete the look", productSource("Complete the look"), { pages: ["product"], reorderable: false }),

    section("onyx_collection", "Shop page", [
      text("title", "Heading", "Shop"),
      toggle("showSearch", "Show the search box", true),
      text("searchLabel", "Words above the search box", "Search products"),
      text("searchPlaceholder", "Search box words", "Search products"),
      toggle("showCategoryFilter", "Show category links", false),
      toggle("showSort", "Show sorting", false),
      number("perPage", "Products before 'Show more'", 24),
      text("moreLabel", "Show more words", "Show more"),
      text("noResultsText", "Nothing found message", "No products match that search."),
      text("emptyText", "Empty shop message", "No products here yet."),
    ], { pages: ["shop"], supportsToggle: false, reorderable: false }),

    section("onyx_card", "Product cards", [
      toggle("showPrice", "Show prices", true),
      toggle("showSoldOut", "Show the sold out label", true),
      text("soldOutLabel", "Sold out words", "Sold out"),
      select("imageShape", "Photo shape", "square", [["square", "Square"], ["portrait", "Portrait"]]),
      toggle("showSecondPhoto", "Show a second photo on hover", false),
    ], { pages: ["home", "shop"], supportsToggle: false, reorderable: false }),

    section("onyx_search", "Search", [
      text("title", "Heading", "Search"),
      text("placeholder", "Box words", "Search products"),
      number("limit", "How many results", 8),
      text("noResultsText", "Nothing found message", "No products match your search."),
    ], { pages: ["home"], supportsToggle: false, reorderable: false }),

    section("onyx_bag", "Bag", [
      text("emptyTitle", "Empty bag heading", "Your bag is empty"),
      text("emptyButton", "Empty bag button", "Continue shopping"),
    ], { pages: ["cart"], supportsToggle: false, reorderable: false }),

    section("onyx_wishlist", "Wishlist page", [
      text("title", "Heading", "Wishlist"),
      text("emptyTitle", "Empty heading", "Nothing saved yet"),
      text("emptyText", "Empty message", "Tap the heart on a product to keep it here."),
      text("buttonLabel", "Button words", "Shop all"),
    ], { pages: ["shop"], supportsToggle: false, reorderable: false }),

    section("onyx_journal", "Blog page", [
      text("title", "Heading", "Blog"),
      area("intro", "Intro", ""),
    ], { pages: ["blog"], supportsToggle: false, reorderable: false }),
  ],

  uiStrings: { searchPlaceholder: "Search products", addToCart: "Add to bag", shoppingCart: "Your bag", cartEmptyTitle: "Your bag is empty", discountCodePlaceholder: "Discount code", defaultVariant: "" },

  brandingSpec: {
    logo: { recommendedSize: "500 × 140 px", maxWidth: 1000, maxHeight: 400, maxBytesMb: 5 },
    colorPresets: [
      { name: "Onyx and lilac", background: "#FFFFFF", surface: "#F5F3FA", text: "#080809", accent: "#080809", accentText: "#FFFFFF" },
      { name: "Espresso", background: "#FFFFFF", surface: "#F6F0EA", text: "#1B1210", accent: "#1B1210", accentText: "#FFFFFF" },
      { name: "Plum", background: "#FFFFFF", surface: "#F6EFF5", text: "#1C0D1A", accent: "#4A1D42", accentText: "#FFFFFF" },
    ],
  },
};

// Styling words a live website may show until the owner writes their own.
const SAMPLE_WORDS = [
  "header.bagLabel", "onyx_hero.eyebrow", "onyx_hero.heading", "onyx_hero.buttonLabel", "onyx_triptych.heading",
  "latest_posts.linkLabel", "onyx_mailing.eyebrow", "onyx_mailing.heading", "onyx_mailing.errorText",
  "footer.copyrightText", "footer.paymentLabel", "onyx_product.swipeLabel", "onyx_product.lengthGuideLabel",
  "onyx_product.buyNowLabel", "onyx_finish.heading", "onyx_collection.moreLabel", "onyx_collection.noResultsText",
  "onyx_collection.emptyText", "onyx_wishlist.emptyTitle", "onyx_wishlist.emptyText",
];
// The demo brand's name: a live website uses the store's own name instead.
const DEMO_NAMES = ["header.logoText", "footer.brandName"];

onyxRowThemeBase.editableSections = onyxRowThemeBase.editableSections.map((part) => ({
  ...part,
  fields: part.fields.map((entry) => {
    const id = `${part.id}.${entry.key}`;
    return DEMO_NAMES.includes(id) ? { ...entry, ...demo } : SAMPLE_WORDS.includes(id) ? { ...entry, ...sample } : entry;
  }),
}));

export const onyxRowTheme: ThemeDefinition = withEditorMetadata(onyxRowThemeBase);
export const theme = onyxRowTheme;
export default onyxRowTheme;
