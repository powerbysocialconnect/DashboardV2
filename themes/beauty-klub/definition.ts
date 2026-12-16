import { withBeautyKlubEditorMetadata } from "./editorMeta";
import type {
  ThemeDefinition,
  ThemeFieldDefinition,
  ThemeSectionDefinition,
} from "@/lib/themes/types";
import {
  createAnnouncementBarSection,
  createFooterSection,
  createHeaderSection,
} from "@/lib/themes/sectionBuilders";

/**
 * Beauty Klub: pink skincare storefront with a giant wordmark hero, category circles,
 * brand strip, product shelves (one card snippet, 3 styles), countdown banners,
 * a custom product page and a custom bag drawer.
 * Defaults come from the approved Stage 1 demo (demos.pixeocommerce.com/beautyKlub).
 * Section map: BEAUTY_KLUB_AXEL_SECTION_HANDOFF.md (G1-G6, H1-H10, P1-P5, C1-C5, F1-F4).
 */

const IMG = "/themes/beauty-klub";

// ─── field helpers ──────────────────────────────────────────────────────────

const text = (key: string, label: string, defaultValue = "", helpText?: string): ThemeFieldDefinition => ({
  key,
  label,
  type: "text",
  defaultValue,
  ...(helpText ? { helpText } : {}),
});
const area = (key: string, label: string, defaultValue = "", helpText?: string): ThemeFieldDefinition => ({
  key,
  label,
  type: "textarea",
  defaultValue,
  ...(helpText ? { helpText } : {}),
});
const url = (key: string, label: string, defaultValue = "", helpText?: string): ThemeFieldDefinition => ({
  key,
  label,
  type: "url",
  defaultValue,
  ...(helpText ? { helpText } : {}),
});
const img = (key: string, label: string, defaultValue = "", helpText?: string): ThemeFieldDefinition => ({
  key,
  label,
  type: "image",
  defaultValue,
  ...(helpText ? { helpText } : {}),
});
const bool = (key: string, label: string, defaultValue: boolean): ThemeFieldDefinition => ({
  key,
  label,
  type: "boolean",
  defaultValue,
});
const num = (key: string, label: string, defaultValue: number, min?: number, max?: number): ThemeFieldDefinition => ({
  key,
  label,
  type: "number",
  defaultValue,
  ...(min !== undefined ? { min } : {}),
  ...(max !== undefined ? { max } : {}),
});
const color = (key: string, label: string, defaultValue = "", helpText?: string): ThemeFieldDefinition => ({
  key,
  label,
  type: "color",
  defaultValue,
  ...(helpText ? { helpText } : {}),
});
const select = (
  key: string,
  label: string,
  options: Array<[string, string]>,
  defaultValue: string
): ThemeFieldDefinition => ({
  key,
  label,
  type: "select",
  defaultValue,
  options: options.map(([value, optionLabel]) => ({ value, label: optionLabel })),
});
const links = (
  key: string,
  label: string,
  defaults: Array<{ label: string; url: string }>,
  maxItems = 12
): ThemeFieldDefinition => ({
  key,
  label,
  type: "repeater",
  maxItems,
  defaultValue: defaults,
  itemFields: [text("label", "Label"), url("url", "Link")],
});
/** Sample footer links; the footer swaps "/#footer" for the store page of the same name when it exists. */
const footerLinks = (labels: string[]) => labels.map((label) => ({ label, url: "/#footer" }));

/** Footer menu 2 and 3 pages, created with starter text when the theme is applied (see starterPages). */
const MENU2_PAGES = ["Delivery", "Return Policy", "Gift Card", "Loyalty Program"];
const MENU3_PAGES = ["About Us", "Reviews", "Contacts", "Stores"];

const CARD_STYLES: Array<[string, string]> = [
  ["dots", "Colour dots"],
  ["sizes", "Size pills"],
  ["plain", "Plain"],
];

/** H4/H5/H7/H9 and P5: one shelf type, one product-card snippet. */
function shelf(opts: {
  id: string;
  label: string;
  anchorId: string;
  title: string;
  cardStyle: "dots" | "sizes" | "plain";
  offset: number;
  large?: boolean;
  viewAllUrl?: string;
  type?: string;
}): ThemeSectionDefinition {
  return {
    id: opts.id,
    type: opts.type ?? "bk_product_shelf",
    label: opts.label,
    description: "Title, view-all arrow and a row of product cards",
    supportsToggle: true,
    defaultEnabled: true,
    fields: [
      text("title", "Title", opts.title),
      text("anchorId", "Anchor ID", opts.anchorId, "A short word such as new (no #). Menu links then jump here with /#new"),
      url("viewAllUrl", "View-all link", opts.viewAllUrl ?? "/collections/all"),
      text("viewAllLabel", "View-all label (screen readers)", `Explore ${opts.title.toLowerCase()}`),
      select(
        "source",
        "Products to show",
        [
          ["latest", "Latest products"],
          ["category", "One of my categories"],
          ["manual", "Hand-picked products"],
        ],
        "latest"
      ),
      { key: "categoryId", label: "Category", type: "category_pick", hint: "Pick the category whose products you want to show." },
      { key: "productIds", label: "Hand-picked products", type: "product_multi", defaultValue: [] },
      num("offset", "Skip the first N products", opts.offset, 0, 200),
      num("limit", "Number of products", 4, 1, 12),
      select("cardStyle", "Card style", CARD_STYLES, opts.cardStyle),
      bool("large", "Large two-line title", opts.large ?? false),
    ],
  };
}

const beautyKlubBase: ThemeDefinition = {
  code: "beauty-klub",
  name: "Beauty Klub",
  version: 1,
  supportsReviews: false,
  supportsWishlist: true,
  description:
    "A bright pink skincare theme with a giant wordmark hero, category circles, brand strip, product shelves, countdown banners and a pink footer.",
  minPlan: "Premium Store",
  // Missing footer pages are created when the theme is applied, so the live footer keeps the
  // demo's menus. The category menu's "Stores" / "Gift Cards" tabs open the same pages.
  starterPages: [...MENU2_PAGES, ...MENU3_PAGES],

  // What the two button settings control here (see sections.tsx and Footer.tsx).
  buttonLooks: {
    main: {
      fill: "text",
      text: "background",
      hint: "Solid buttons in the page sections. Leave on Auto to keep the theme's own look.",
    },
    second: {
      fill: "transparent",
      text: "text",
      hint: "Outline buttons in the page sections, and the subscribe button in the footer. Leave on Auto to keep the theme's own look.",
    },
  },

  editableTokens: [
    { key: "background", label: "Page Background", type: "color", defaultValue: "#FFFFFF" },
    { key: "surface", label: "Card / Tile Background", type: "color", defaultValue: "#F5F5F5" },
    { key: "text", label: "Text Color", type: "color", defaultValue: "#111111" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#5B5357" },
    { key: "accent", label: "Accent (pink)", type: "color", defaultValue: "#F27BA8" },
    { key: "accentText", label: "Text on Accent", type: "color", defaultValue: "#111111" },
    { key: "border", label: "Border Color", type: "color", defaultValue: "#E4E0E2" },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Bricolage Grotesque" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Arial" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "13" },
    {
      key: "buttonStyle",
      label: "Button Style",
      type: "text",
      defaultValue: "soft",
      helpText: "Soft (slightly rounded), pill or square corners",
      options: [
        { value: "soft", label: "Soft" },
        { value: "pill", label: "Pill" },
        { value: "square", label: "Square" },
      ],
    },
  ],

  editableSections: [
    // G4 announcement bar (rendered under the category nav by the theme header).
    // Off by default with neutral sample text: only announce offers the store's checkout really applies.
    createAnnouncementBarSection({
      defaultEnabled: false,
      defaultText: "Free delivery on your first order",
      defaultBg: "",
      defaultTextColor: "",
      extraFields: [
        select(
          "showOn",
          "Show on",
          [
            ["all", "Every page"],
            ["home", "Home page only"],
            ["product", "Product pages only"],
          ],
          "all"
        ),
      ],
    }),

    // G2 header
    createHeaderSection({
      wishlist: true,
      defaultLogoText: "",
      defaultSticky: true,
      supportsToggle: false,
      extraFields: [
        select("homeLogo", "Logo on the home page", [["monogram", "Monogram"], ["wordmark", "Wordmark + tagline"]], "monogram"),
        select("innerLogo", "Logo on other pages (desktop)", [["monogram", "Monogram"], ["wordmark", "Wordmark + tagline"]], "wordmark"),
        bool("useStoreLogo", "Use the uploaded store logo when there is one", true),
        text("monogramFirst", "Monogram first letter", "", "Empty = initials of the store name"),
        text("monogramSecond", "Monogram second letter", ""),
        text("wordmarkText", "Wordmark text", "", "Empty = store name. The part after the first space gets a little extra space."),
        text("tagline", "Tagline under the wordmark", ""),
        color("highlightColor", "Secondary accent (links, highlighted menu item)", "#A52959"),
        bool("showSearch", "Show search", true),
        bool("showBag", "Show bag", true),
        bool("showAccount", "Show account", true),
        bool("showShareOnProduct", "Show share on product pages (mobile)", true),
        url("accountUrl", "Account link", "/orders"),
        text("homeLabel", "Logo label (screen readers)", "", "Empty = store name"),
        text("searchLabel", "Search label", "Search"),
        text("bagLabel", "Bag label", "Open your bag"),
        text("accountLabel", "Account label", "Account"),
        text("menuLabel", "Menu label", "Open menu"),
        text("backLabel", "Back label", "Back to shop"),
        text("shareLabel", "Share label", "Share product"),
        // G5 search panel (drops under the header, searches the store's products)
        text("searchPlaceholder", "Search box placeholder", "Search products"),
        text("searchInputLabel", "Search box label (screen readers)", "Search products"),
        text("searchCloseLabel", "Close search label", "Close search"),
        text("searchResultsText", "Results count text", "{count} products", "{count} = number of matches"),
        text("searchResultsTextOne", "Results count text (one match)", "{count} product"),
        text("searchEmptyText", "No results text", "No results for “{query}”", "{query} = what the shopper typed"),
        text("searchEmptyHint", "No results hint", "Try another product name or a shorter word."),
        text("searchLoadingText", "Searching text", "Searching..."),
        text("searchErrorText", "Search problem text", "Search is not working right now."),
        text("searchRetryText", "Try again button", "Try again"),
        text("searchMoreText", "Show more button", "Show more results"),
        num("searchMaxResults", "Most results to show", 8, 1, 24),
      ],
    }),

    // G1 utility bar
    {
      id: "utility_bar",
      type: "bk_utility_bar",
      label: "Utility Bar",
      description: "Small links above the logo (desktop). Off by default: the category menu already covers these links",
      supportsToggle: true,
      defaultEnabled: false,
      fields: [
        links("links", "Left links", [
          { label: "New Items", url: "/#new" },
          { label: "Catalog", url: "/collections/all" },
        ], 4),
        text("rightLabel", "Right link label", "", "e.g. Sale, when you run one. Empty = hidden"),
        url("rightUrl", "Right link", ""),
      ],
    },

    // G3 category nav
    {
      id: "category_nav",
      type: "bk_category_nav",
      label: "Category Menu",
      description: "Menu row under the logo; the last item can be highlighted. Links that lead nowhere are hidden on your live store",
      supportsToggle: true,
      defaultEnabled: true,
      fields: [
        // Sample menu like the demo. On a live store each tab only shows when it leads
        // somewhere: "/#footer" opens the store page of the same name, "/#new" / "/#brands"
        // need their home section on, the sample "Sale" tab opens the sale page only while a
        // product is discounted, and the sample "Promotions" / "Customer Days" tabs stay demo-only.
        links("items", "Menu items", [
          { label: "Brands", url: "/#brands" },
          { label: "New Arrivals", url: "/#new" },
          { label: "Promotions", url: "/#sale" },
          { label: "Customer Days", url: "/#sale" },
          { label: "Stores", url: "/#footer" },
          { label: "Gift Cards", url: "/#footer" },
          { label: "Sale", url: "/#sale" },
        ], 9),
        bool("highlightLast", "Highlight the last item", true),
        text("ariaLabel", "Menu label (screen readers)", "Shop categories"),
      ],
    },

    // H1 hero wordmark
    {
      id: "hero_wordmark",
      type: "bk_hero_wordmark",
      label: "Hero Wordmark",
      description: "Your store name in giant letters, with a tilted product photo",
      supportsToggle: true,
      defaultEnabled: true,
      fields: [
        text("text", "Wordmark text", "", "Empty = store name"),
        color("textColor", "Wordmark colour", "var(--pc-accent)"),
        img("image", "Product photo", `${IMG}/hero-cream.webp`, "Transparent cut-out works best, about 640 × 560 px"),
        text("imageAlt", "Photo description", "Open frosted skincare cream jar with a champagne-gold lid"),
        num("tilt", "Photo tilt (degrees)", -9, -30, 30),
        num("offsetY", "Photo vertical offset (px)", 0, -120, 120),
      ],
    },

    // H2 category circles
    {
      id: "category_circles",
      type: "bk_category_circles",
      label: "Category Circles",
      hint: "A row of round pictures that open your categories.",
      description: "Round category images with labels",
      supportsToggle: true,
      defaultEnabled: true,
      fields: [
        {
          ...select(
            "source",
            "Which circles to show",
            [
              ["categories", "Use my categories"],
              ["custom", "My own list"],
            ],
            "categories"
          ),
          level: "simple",
          group: "content",
          hint: "Add pictures to your categories to fill these circles.",
        },
        {
          key: "items",
          label: "My circles",
          hint: "Each circle has a name, a picture and a link. Sample circles: replace them with your own.",
          type: "repeater",
          level: "simple",
          group: "content",
          visibleWhen: { field: "source", equals: "custom" },
          isSample: true,
          sampleAction: "use_my_categories",
          maxItems: 10,
          itemFields: [
            { key: "categoryId", label: "Category", type: "category_pick" },
            text("label", "Name"),
            img("image", "Picture"),
            url("url", "Opens"),
          ],
          defaultValue: [
            { label: "Cleansers", image: `${IMG}/category-1.webp`, url: "/#new" },
            { label: "Serums", image: `${IMG}/category-2.webp`, url: "/#serums" },
            { label: "Moisturizers", image: `${IMG}/category-3.webp`, url: "/#new" },
            { label: "SPF", image: `${IMG}/category-4.webp`, url: "/#new" },
            { label: "Masks", image: `${IMG}/category-5.webp`, url: "/#new" },
            { label: "Eye Care", image: `${IMG}/category-6.webp`, url: "/#new" },
            { label: "Body Care", image: `${IMG}/category-7.webp`, url: "/#body" },
          ],
        },
        { ...text("ariaLabel", "Row label (screen readers)", "Skincare categories"), level: "advanced" },
      ],
    },

    // H3 brand strip
    {
      id: "brand_strip",
      type: "bk_brand_strip",
      label: "Brand Strip",
      description: "Row of brand tiles (logo image or styled text)",
      supportsToggle: true,
      // Off by default: the sample brand names are for the demo only.
      defaultEnabled: false,
      fields: [
        text("anchorId", "Anchor ID", "brands"),
        text("ariaLabel", "Row label (screen readers)", "Featured brands"),
        color("borderColor", "Tile border colour", "#A9A0A5"),
        num("columns", "Tiles per row (desktop)", 6, 2, 8),
        { key: "displayFont", label: "Bold display font", type: "font", defaultValue: "", helpText: "Empty = heading font" },
        { key: "serifFont", label: "Serif font", type: "font", defaultValue: "Georgia" },
        { key: "spacedFont", label: "Spaced capitals font", type: "font", defaultValue: "Arial" },
        {
          key: "items",
          label: "Brands",
          type: "repeater",
          maxItems: 8,
          itemFields: [
            text("text", "Brand name"),
            img("logo", "Logo image (optional)"),
            select("style", "Text style", [["display", "Bold display"], ["serif", "Serif"], ["spaced", "Spaced capitals"]], "display"),
            url("url", "Link"),
          ],
          defaultValue: [
            { text: "Nacre", logo: "", style: "display", url: "/#new" },
            { text: "fieldwork", logo: "", style: "serif", url: "/#new" },
            { text: "SOFT FORM", logo: "", style: "spaced", url: "/#new" },
            { text: "june & coast", logo: "", style: "serif", url: "/#new" },
            { text: "AMBERLAB", logo: "", style: "display", url: "/#new" },
            { text: "Good Hour", logo: "", style: "spaced", url: "/#new" },
          ],
        },
      ],
    },

    // H4 shelf
    shelf({ id: "shelf_new", label: "Product Shelf: New", anchorId: "new", title: "New", cardStyle: "dots", offset: 0 }),
    // H5 shelf
    shelf({ id: "shelf_serums", label: "Product Shelf: Serums", anchorId: "serums", title: "Serums & Treatments", cardStyle: "sizes", offset: 4 }),

    // H6 countdown banners
    {
      id: "countdown_banners",
      type: "bk_countdown_banners",
      label: "Countdown Banners",
      description: "Two campaign images with a live sale countdown",
      supportsToggle: true,
      defaultEnabled: true,
      fields: [
        text("anchorId", "Anchor ID", "sale"),
        text("ariaLabel", "Row label (screen readers)", "Sale"),
        text("daysLabel", "Days label", "Days"),
        text("caption", "Caption", "Left until the end of the sale"),
        {
          key: "items",
          label: "Banners",
          type: "repeater",
          maxItems: 2,
          itemFields: [
            img("image", "Image"),
            text("imageAlt", "Image description"),
            url("url", "Link"),
            text(
              "endsAt",
              "Sale end date and time",
              "",
              "e.g. 2027-01-31T23:59. The countdown only shows while this date is in the future; empty = no countdown."
            ),
          ],
          defaultValue: [
            { image: `${IMG}/campaign-still-life.webp`, imageAlt: "Skincare bottles on pink plinths", url: "/collections/all", endsAt: "" },
            { image: `${IMG}/campaign-portrait.webp`, imageAlt: "Close-up portrait of two skincare models", url: "/collections/all", endsAt: "" },
          ],
        },
      ],
    },

    // H7 shelf
    shelf({ id: "shelf_hair", label: "Product Shelf: Hair", anchorId: "hair", title: "Hair & Scalp", cardStyle: "dots", offset: 8 }),

    // H8 wordmark divider
    {
      id: "wordmark_divider",
      type: "bk_wordmark_divider",
      label: "Wordmark Divider",
      description: "A coloured band with your store name",
      supportsToggle: true,
      defaultEnabled: true,
      fields: [
        text("text", "Wordmark text", "", "Empty = store name"),
        color("textColor", "Text colour", "var(--pc-accent)"),
        color("bgColor", "Background colour", "#FBDEEA"),
      ],
    },

    // H9 shelf
    shelf({ id: "shelf_body", label: "Product Shelf: Body", anchorId: "body", title: "Body Care", cardStyle: "plain", offset: 12 }),

    // H10 button CTA
    {
      id: "catalog_cta",
      type: "bk_button_cta",
      label: "Catalog Button",
      description: "Centred button with an arrow",
      supportsToggle: true,
      defaultEnabled: true,
      fields: [
        { ...text("label", "Button label", "View the entire catalog"), buttonColour: true },
        url("url", "Button link", "/collections/all"),
        select("style", "Button style", [["outline-pill", "Outline pill"], ["solid-pill", "Solid pill"], ["outline", "Outline"]], "outline-pill"),
      ],
    },

    // Product card snippet (shared by every shelf, the pairings and the bag)
    {
      id: "product_card",
      type: "bk_product_card",
      label: "Product Card",
      description: "Settings for the one product card used everywhere (3 styles)",
      supportsToggle: false,
      defaultEnabled: true,
      fields: [
        {
          key: "swatches",
          label: "Colour dots",
          type: "repeater",
          maxItems: 6,
          itemFields: [color("color", "Colour")],
          // Decorative; empty by default so cards never suggest shades a product does not have.
          defaultValue: [],
        },
        text(
          "sizes",
          "Fallback size pills (comma separated)",
          "",
          "Size pills show each product's own option values; this is only used for products without options."
        ),
        bool("showKind", "Show the collection name above the product name", true),
        bool("hideZeroDecimals", "Show whole prices without .00", true),
        text("saveLabel", "Save button label (screen readers)", "Save"),
        text("swatchesLabel", "Colour dots label (screen readers)", "{count} formulas"),
      ],
    },

    // P1 breadcrumb
    {
      id: "breadcrumb",
      type: "bk_breadcrumb",
      label: "Product Breadcrumb",
      description: "Home / collection / product trail (desktop)",
      supportsToggle: true,
      defaultEnabled: true,
      fields: [
        text("homeLabel", "Home label", "Home"),
        links("items", "Middle links", [{ label: "Skincare", url: "/collections/all" }], 3),
        bool("showCategory", "Add the product's collection", true),
        text("ariaLabel", "Trail label (screen readers)", "Breadcrumb"),
      ],
    },

    // P2 product main
    {
      id: "product_main",
      type: "bk_product_main",
      label: "Product Details",
      description: "Gallery, title, formula row, price, add to cart and size line",
      supportsToggle: false,
      defaultEnabled: true,
      fields: [
        select("galleryLayout", "Gallery layout", [["thumbs-left", "Thumbnails on the left"], ["single", "Main image only"]], "thumbs-left"),
        bool("showBrandLine", "Show a brand line above the product name", true),
        text("brandLine", "Brand line", "", "Empty = store name"),
        text("sizeChip", "Size chip (mobile, when the product has no size option)", "", "Empty = hidden"),
        text("formulaLabel", "Formula label (when the product has no options)", "", "Empty = no formula row"),
        text("formulaLabelMobile", "Formula label on mobile", ""),
        text("formulaAriaLabel", "Formula selector label (screen readers)", "Formula and stock"),
        text("inStockLabel", "In-stock label", "In stock"),
        bool("showLowStock", "Show a low-stock note (from real inventory)", true),
        num("lowStockThreshold", "Low-stock note from this many left", 5, 1, 100),
        text("lowStockTemplate", "Low-stock note", "Only {count} left", "{count} is filled in"),
        text("soldOutLabel", "Sold-out label", "Sold out"),
        bool("showSwatches", "Show colour dots", true),
        text("swatchesAriaLabel", "Colour dots label (screen readers)", "Available formulas"),
        text("swatchLabel", "Single dot label (screen readers)", "Formula"),
        text("addToCartLabel", "Add to cart label", "Add to cart"),
        text("unavailableLabel", "Unavailable label", "Unavailable"),
        text("addingLabel", "Adding label", "Adding..."),
        bool("showWishlist", "Show save button", true),
        text("saveLabel", "Save label (screen readers)", "Save"),
        text("availabilityLabel", "Availability link text", "", "Leave empty to hide the link"),
        url("availabilityUrl", "Availability link", "/#footer"),
        bool("showDescription", "Show the product description under the button (desktop)", true),
        text("sizeLineLabel", "Size line label", "Size:"),
        text("sizeLineValue", "Size line value", "", "Applies to every product; empty = hidden"),
        text("prevImageLabel", "Previous image label", "Previous image"),
        text("nextImageLabel", "Next image label", "Next image"),
        text("viewImageLabel", "Thumbnail label", "View image"),
      ],
    },

    // P3 accordions
    {
      id: "product_accordions",
      type: "bk_product_accordions",
      label: "Product Accordions",
      description: "Fold-out details on mobile",
      supportsToggle: true,
      defaultEnabled: true,
      fields: [
        {
          key: "items",
          label: "Accordions",
          type: "repeater",
          maxItems: 8,
          itemFields: [
            text("title", "Title"),
            area("body", "Content"),
            select("source", "Content source", [["custom", "This text"], ["description", "Product description (falls back to this text)"]], "custom"),
            bool("open", "Open by default", false),
            bool("enabled", "Show", true),
          ],
          // The demo's titles. Specification shows the product description; the others
          // stay hidden until the owner adds their text (no sample product facts or reviews).
          defaultValue: [
            { title: "Specification", body: "", source: "description", open: true, enabled: true },
            { title: "Review", body: "", source: "custom", open: false, enabled: true },
            { title: "Compound", body: "", source: "custom", open: false, enabled: true },
            { title: "Application", body: "", source: "custom", open: false, enabled: true },
            { title: "Additional information", body: "", source: "custom", open: false, enabled: true },
          ],
        },
      ],
    },

    // P4 sticky buy bar
    {
      id: "sticky_buy_bar",
      type: "bk_sticky_buy_bar",
      label: "Sticky Buy Bar",
      description: "Add-to-cart bar fixed to the bottom on mobile",
      supportsToggle: true,
      defaultEnabled: true,
      fields: [
        bool("showOnMobile", "Stick to the bottom on mobile", true),
        color("buttonColor", "Button colour on mobile", "var(--pc-accent)"),
        color("buttonTextColor", "Button text colour on mobile", "var(--pc-text)"),
      ],
    },

    // P5 pairings shelf
    shelf({
      id: "pairings",
      type: "bk_pairings",
      label: "Product Pairings",
      anchorId: "pairings",
      title: "Explore the perfect pairings",
      cardStyle: "dots",
      offset: 16,
      large: true,
    }),

    // G5 / C1-C5 bag drawer
    {
      id: "cart_drawer",
      type: "bk_cart_drawer",
      label: "Bag Drawer",
      description: "Slide-out bag: promo progress, lines, pairing, subtotal",
      supportsToggle: false,
      defaultEnabled: true,
      fields: [
        text("title", "Title", "Your Bag"),
        text("closeLabel", "Close label", "Close bag"),
        text("emptyText", "Empty bag text", "Your bag is empty."),
        bool(
          "promoEnabled",
          "Show a promo progress bar (only for an offer your checkout really applies)",
          false
        ),
        // Neutral sample text; the bar stays off until the owner turns on a real offer.
        num("promoThreshold", "Promo threshold (store currency)", 50, 0, 100000),
        text("promoReward", "Reward text", "free delivery"),
        text("promoTemplate", "Progress text", "Add {amount} more for {reward}", "{amount} and {reward} are filled in"),
        text("promoDoneText", "Reached text", "Your bag qualifies for free delivery"),
        text("promoAriaLabel", "Progress bar label (screen readers)", "Progress towards {reward}"),
        text("deliveryNote", "Note under the promo bar", ""),
        bool("showDiscountCode", "Show the discount code field", true),
        text("discountLabel", "Discount code label", "Discount code"),
        text("discountPlaceholder", "Discount code placeholder", "ENTER CODE"),
        text("discountApplyLabel", "Apply button label", "Apply"),
        text("discountApplyingLabel", "Apply button label while checking", "..."),
        text("discountOffSuffix", "Applied discount suffix", "OFF", "Shown after the amount, e.g. 10% OFF"),
        text("discountRemoveLabel", "Remove discount label", "Remove"),
        text("discountLineLabel", "Discount line label", "Discount"),
        text("totalLabel", "Total label (after a discount)", "Total"),
        text("orderNoteLabel", "Order note label (when order notes are on)", "Order note"),
        text("orderNotePlaceholder", "Order note placeholder", "Add delivery instructions or a gift note..."),
        text("orderNoteHint", "Order note hint", "The store will see this with your order."),
        text("orderNoteLeftTemplate", "Characters-left text", "{count} left", "{count} is filled in"),
        color("trackColor", "Progress track colour", "#F8E3EC"),
        bool("pairingsEnabled", "Show a pairing", true),
        text("pairingsTitle", "Pairing title", "Perfect Pairings"),
        { key: "pairingProductIds", label: "Pairing product", type: "product_multi", defaultValue: [] },
        num("pairingOffset", "Or: use the Nth latest product", 19, 0, 200),
        text("pairingAddLabel", "Pairing add label", "Add"),
        text("removeLabel", "Remove label", "Remove"),
        text("decreaseLabel", "Decrease label (screen readers)", "Decrease quantity"),
        text("increaseLabel", "Increase label (screen readers)", "Increase quantity"),
        text("subtotalLabel", "Subtotal label", "Subtotal"),
        text("note", "Note under subtotal", "Delivery and discounts calculated at checkout."),
        text("checkoutLabel", "Checkout label", "Checkout"),
        text("previewCheckoutLabel", "Checkout label in theme preview", "Preview only"),
        text("viewBagLabel", "View bag label", "View Bag"),
      ],
    },

    // G6 / F1-F4 footer
    createFooterSection({
      defaultBrandName: "",
      defaultBrandDescription:
        "Find the cleansers, treatments and everyday essentials that earn their place on your shelf.\nBuild a routine that suits your skin, from the first cleanse to the last layer.",
      defaultCopyright: "",
      supportsToggle: false,
      extraFields: [
        text("anchorId", "Anchor ID", "footer"),
        color("bgColor", "Background colour", "var(--pc-accent)"),
        color("textColor", "Text colour", "#26131D"),
        text("menu1Title", "Menu 1 title", "Shop"),
        // Sample menus like the demo. A "/#footer" link opens the store's own page with the
        // same name (Delivery, Contacts, ...) once that page exists; on a live store links that
        // lead nowhere are hidden, and a column left empty is dropped.
        links("menu1Links", "Menu 1 links", [
          { label: "Brands", url: "/#brands" },
          { label: "New Arrivals", url: "/#new" },
          { label: "Promotions", url: "/#sale" },
          { label: "Customer Days", url: "/#sale" },
        ], 8),
        text("menu2Title", "Menu 2 title", "For buyers"),
        links("menu2Links", "Menu 2 links", footerLinks(MENU2_PAGES), 8),
        text("menu3Title", "Menu 3 title", "About the company"),
        links("menu3Links", "Menu 3 links", footerLinks(MENU3_PAGES), 8),
        bool("showNewsletter", "Show newsletter", true),
        url(
          "newsletterAction",
          "Newsletter sign-up form URL",
          "",
          "Add your sign-up form URL to collect emails. Until then the live sign-up shows your \"no sign-up address\" message and sends nothing."
        ),
        text(
          "newsletterFieldName",
          "Email field name for that form",
          "email",
          "e.g. EMAIL for Mailchimp."
        ),
        text("newsletterHeading", "Newsletter heading", "", "Empty = Get <store name> news"),
        text("emailLabel", "Email label (screen readers)", "Email address"),
        text("newsletterPlaceholder", "Email placeholder", "Enter your email"),
        { ...text("newsletterButton", "Button label", "Subscribe to our news"), buttonColour: true },
        text("newsletterConsent", "Consent note", "By subscribing, you agree to our Privacy Policy."),
        text("newsletterInvalid", "Invalid email message", "Enter a valid email address."),
        text("newsletterPreviewText", "Message in theme preview", "Preview only: sign-ups are not sent."),
        text("newsletterClosedText", "Message without a sign-up URL", "Sign-ups open soon."),
        bool("showApp", "Show app card", true),
        text("appText", "App card text", "Download our app to keep up with the latest news"),
        url("appUrl", "App card link", "", "Empty = the card is hidden on your live store."),
        links("legalLinks", "Legal links", footerLinks(["Privacy Policy", "Public Offer", "User Agreement", "Site Map"]), 6),
        bool("showCity", "Show city selector", true),
        text("cityLabel", "City label", "Your city"),
        text("cityOptions", "Cities (comma separated)", "London, Manchester, Edinburgh", "The sample list shows in the demo only; add your own cities to show the picker on your store."),
        // The store's social links (Theme & Design) replace these sample links when set.
        links("socialLinks", "Social links (used when the store has none)", footerLinks(["Instagram", "Facebook", "YouTube", "TikTok"]), 6),
        bool("showWordmark", "Show giant wordmark", true),
        text("wordmarkText", "Giant wordmark text", "", "Empty = store name"),
        color("wordmarkColor", "Giant wordmark colour", "#FFFFFF"),
      ],
    }),
  ],

  // The theme renders its own product page and bag; these keep the shared fallbacks in step.
  productPage: {
    showBreadcrumbs: true,
    galleryLayout: "thumbs-left",
    optionStyle: "buttons",
    infoBlockStyle: "accordion",
    addToCartLabel: "Add to cart",
    showPriceInButton: false,
    showQuantity: false,
    showBuyNow: false,
    showRelatedProducts: true,
    relatedHeading: "Explore the perfect pairings",
    relatedCount: 4,
  },

  cartDrawer: {
    cartType: "drawer",
    title: "Your Bag",
    freeDeliveryEnabled: false,
    orderNoteEnabled: true,
    orderNoteLabel: "Order note",
    upsellEnabled: true,
    upsellHeading: "Perfect Pairings",
    upsellMaxItems: 1,
    deliveryNoteText: "Delivery and discounts calculated at checkout.",
  },

  brandingSpec: {
    logo: {
      recommendedSize: "400 × 120 px",
      maxWidth: 1000,
      maxHeight: 300,
      maxBytesMb: 5,
    },
    colorPresets: [
      { name: "Klub Pink", background: "#FFFFFF", surface: "#F5F5F5", text: "#111111", accent: "#F27BA8", accentText: "#111111" },
      { name: "Lilac", background: "#FFFFFF", surface: "#F4F1F8", text: "#1B1424", accent: "#B79BE6", accentText: "#1B1424" },
      { name: "Peach", background: "#FFFFFF", surface: "#F7F3F0", text: "#1E1411", accent: "#F6A57C", accentText: "#1E1411" },
      { name: "Mint", background: "#FFFFFF", surface: "#F2F6F4", text: "#0F1A15", accent: "#86D3B0", accentText: "#0F1A15" },
    ],
  },
};

/** Plain labels, Simple/Advanced levels and hints (themes/beauty-klub/editorMeta.ts). */
export const beautyKlubTheme: ThemeDefinition = withBeautyKlubEditorMetadata(beautyKlubBase);

export const theme = beautyKlubTheme;
export default beautyKlubTheme;
