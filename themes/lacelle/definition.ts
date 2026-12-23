/**
 * Lacelle: editorial hair studio store theme.
 * Matches the static demo at D:\Pixeocommerce Themes\Lacelle\demo with every
 * section, word, photo, link, colour and font editable in the PixeoCommerce editor.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createAnnouncementBarSection, createCategoryTileItemFields } from "@/lib/themes/sectionBuilders";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const text = (key: string, label: string, defaultValue: string, extra: Partial<ThemeFieldDefinition> = {}): ThemeFieldDefinition => ({
  key,
  label,
  type: "text",
  defaultValue,
  ...extra,
});
const textarea = (key: string, label: string, defaultValue: string, extra: Partial<ThemeFieldDefinition> = {}): ThemeFieldDefinition => ({
  key,
  label,
  type: "textarea",
  defaultValue,
  ...extra,
});
const image = (key: string, label: string, defaultValue: string, extra: Partial<ThemeFieldDefinition> = {}): ThemeFieldDefinition => ({
  key,
  label,
  type: "image",
  defaultValue,
  ...extra,
});
const link = (key: string, label: string, defaultValue: string, extra: Partial<ThemeFieldDefinition> = {}): ThemeFieldDefinition => ({
  key,
  label,
  type: "url",
  defaultValue,
  ...extra,
});
const flag = (key: string, label: string, defaultValue: boolean, extra: Partial<ThemeFieldDefinition> = {}): ThemeFieldDefinition => ({
  key,
  label,
  type: "boolean",
  defaultValue,
  ...extra,
});
const num = (key: string, label: string, defaultValue: number, extra: Partial<ThemeFieldDefinition> = {}): ThemeFieldDefinition => ({
  key,
  label,
  type: "number",
  defaultValue,
  ...extra,
});

const SAMPLE_TILES = [
  {
    title: "Bundles",
    subtitle: "B",
    ctaLabel: "Bundles",
    image: "/themes/lacelle/img/category-bundles-478.webp",
    link: "/collections/bundles",
  },
  {
    title: "Wigs",
    subtitle: "W",
    ctaLabel: "Wigs",
    image: "/themes/lacelle/img/category-wigs-478.webp",
    link: "/collections/wigs",
  },
  {
    title: "All hair",
    subtitle: "H",
    ctaLabel: "All hair",
    image: "/themes/lacelle/img/category-all-hair-478.webp",
    link: "/collections/all",
  },
];

const SAMPLE_FAQ = [
  {
    question: "Are your bundles made with human hair?",
    answer: "Check the Hair details section for the fibre and finish of the style you choose.",
    openByDefault: true,
  },
  {
    question: "Are wigs pre-plucked or knots bleached?",
    answer: "Wig details are listed on each product page.",
    openByDefault: false,
  },
  {
    question: "How long do processing and delivery take?",
    answer: "Processing and delivery times are set by the store. Check Delivery and returns on each product page.",
    openByDefault: false,
  },
  {
    question: "Which payment methods do you accept?",
    answer: "Accepted payment methods are shown at checkout.",
    openByDefault: false,
  },
];

const SAMPLE_PRODUCT_ROWS = [
  {
    rowTitle: "Hair details",
    rowText: "List the fibre, origin, finish and weight for each style here.",
    rowOpen: false,
  },
  {
    rowTitle: "Length guide",
    rowText: "Lengths are measured from root to tip with the hair held straight. Curlier textures sit shorter when worn, so choose a little longer than you want to see.",
    rowOpen: false,
  },
  {
    rowTitle: "Care",
    rowText: "Detangle gently from the ends upwards and store your hair somewhere cool and dry, ideally in a satin pouch.",
    rowOpen: false,
  },
  {
    rowTitle: "Delivery and returns",
    rowText: "Add your store delivery times and returns terms here.",
    rowOpen: false,
  },
];

const header: ThemeSectionDefinition = {
  id: "header",
  type: "header",
  label: "Header",
  description: "Logo, menu links, search, wishlist, account and bag.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    image("logoImage", "Logo image (replaces the text logo)", ""),
    text("logoText", "Logo text", "lacelle", { isDemo: true, isSample: true }),
    text("logoSubtext", "Small text under the logo", "HAIR STUDIO", { isDemo: true, isSample: true, liveValue: "" }),
    flag("sticky", "Keep header at top while scrolling", true),
    flag("showSearch", "Show search button", true),
    flag("showWishlist", "Show wishlist", true),
    flag("showAccount", "Show account icon", true),
    link("accountLink", "Account link (empty uses /buying/account)", ""),
    text("menuLabel", "Menu label", "Menu"),
    text("closeLabel", "Close label", "Close"),
    text("searchLabel", "Search label", "Search"),
    text("bagLabel", "Bag label", "Bag"),
    text("accountLabel", "Account label", "Account"),
  ],
};

const hero: ThemeSectionDefinition = {
  id: "hero",
  type: "lacelle_hero",
  label: "Hero",
  description: "Full-width split hero with portrait photo, mixed-style headline and Shop button.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    image("image", "Hero photo", "/themes/lacelle/img/hero-1254.webp"),
    text("imageAlt", "Hero photo description", "Model with long, sleek black hair looking to the side", { isDemo: true, isSample: true, liveValue: "" }),
    text("headingLine1", "Heading, plain word", "hair to", { isDemo: true, isSample: true, liveValue: "the new" }),
    text("headingScript", "Heading, handwritten pink word", "Love", { isDemo: true, isSample: true, liveValue: "Hair" }),
    text("headingInitial", "Heading, large first letter", "A", { isDemo: true, isSample: true, liveValue: "E" }),
    text("headingCaps", "Heading, rest of the word in capitals", "GAIN", { isDemo: true, isSample: true, liveValue: "DIT" }),
    text("subtext", "Spaced line below the heading", "Softness in every strand", { isDemo: true, isSample: true, liveValue: "Shop the collection" }),
    text("ctaLabel", "Button text", "Shop the collection"),
    link("ctaLink", "Button link", "/collections/all"),
  ],
};

const marqueeStrip: ThemeSectionDefinition = {
  id: "marquee_strip",
  type: "marquee_strip",
  label: "Moving message strip",
  description: "Black scrolling announcement strip under the hero. Live stores hide sample offers until you edit them.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    text("text", "Strip message", "FREE DELIVERY ON ORDERS OVER £90", {
      isDemo: true,
      isSample: true,
      liveValue: "",
      hint: "Sample offer shown in preview only. Write your own message before going live.",
    }),
    link("link", "Optional link", ""),
    num("speed", "Scroll speed (seconds per loop)", 48, { min: 15, max: 120 }),
    flag("pauseOnHover", "Pause on hover", true),
  ],
};

const categoryTiles: ThemeSectionDefinition = {
  id: "category_tiles",
  type: "category_tiles",
  label: "Category tiles",
  description: "Three portrait category cards with oversized pink script initial.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    {
      key: "tiles",
      label: "Category tiles",
      type: "repeater",
      maxItems: 6,
      isDemo: true,
      isSample: true,
      defaultValue: SAMPLE_TILES,
      itemFields: [
        ...createCategoryTileItemFields(),
        text("subtitle", "Large script initial", ""),
        text("ctaLabel", "Link label", ""),
      ],
    },
  ],
};

const qualityBanner: ThemeSectionDefinition = {
  id: "quality_banner",
  type: "quality_banner",
  label: "Feel the difference banner",
  description: "Two edge portraits framing the centred mixed-style headline lock-up.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    image("leftImage", "Left portrait photo", "/themes/lacelle/img/banner-left-478.webp"),
    text("leftAlt", "Left photo description", "Model with glossy straight black hair", { isDemo: true, isSample: true, liveValue: "" }),
    image("rightImage", "Right portrait photo", "/themes/lacelle/img/banner-right-478.webp"),
    text("rightAlt", "Right photo description", "Model wearing soft voluminous waves", { isDemo: true, isSample: true, liveValue: "" }),
    text("headingLine1", "Heading, plain word", "feel the", { isDemo: true, isSample: true, liveValue: "made for" }),
    text("headingScript", "Heading, handwritten pink word", "Hair", { isDemo: true, isSample: true, liveValue: "Every" }),
    text("headingInitial", "Heading, large first letter", "D", { isDemo: true, isSample: true, liveValue: "D" }),
    text("headingCaps", "Heading, rest of the word in capitals", "IFFERENCE", { isDemo: true, isSample: true, liveValue: "AY" }),
    text("subtext", "Line under the heading", "Selected for softness, movement and shine", { isDemo: true, isSample: true, liveValue: "" }),
  ],
};

const faq: ThemeSectionDefinition = {
  id: "faq",
  type: "lacelle_faq",
  label: "Questions and answers",
  description: "Dark editorial accordion section for common shopper questions.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    text("heading", "Heading", "Questions"),
    {
      key: "items",
      label: "Questions",
      type: "repeater",
      maxItems: 12,
      defaultValue: SAMPLE_FAQ,
      isDemo: true,
      isSample: true,
      hint: "Sample questions shown in preview only. Add your own store answers to show this section live.",
      itemFields: [
        text("question", "Question", ""),
        textarea("answer", "Answer", ""),
        flag("openByDefault", "Open at the start", false),
      ],
    },
  ],
};

const studioSocial: ThemeSectionDefinition = {
  id: "studio_social",
  type: "studio_social",
  label: "Studio and social",
  description: "Mixed-style social heading with tilted phone collage on the right.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    text("headingLine1", "Heading, plain word", "follow", { isDemo: true, isSample: true, liveValue: "our" }),
    text("headingScript", "Heading, handwritten pink word", "Our", { isDemo: true, isSample: true, liveValue: "Hair" }),
    text("headingInitial", "Heading, large first letter", "S", { isDemo: true, isSample: true, liveValue: "S" }),
    text("headingCaps", "Heading, rest of the word in capitals", "TUDIO", { isDemo: true, isSample: true, liveValue: "TUDIO" }),
    text("handle", "Social handle", "@lacellehair", {
      isDemo: true,
      isSample: true,
      liveValue: "",
      hint: "Sample handle shown in preview only.",
    }),
    link("handleUrl", "Social link", "", { isDemo: true, isSample: true, liveValue: "" }),
    image("image1", "Phone photo 1", "/themes/lacelle/img/phone-straight-508.webp"),
    text("image1Alt", "Phone photo 1 description", "Model with very long, straight black hair", { isDemo: true, isSample: true, liveValue: "" }),
    image("image2", "Phone photo 2", "/themes/lacelle/img/phone-waves-508.webp"),
    text("image2Alt", "Phone photo 2 description", "Model with long, loose black waves", { isDemo: true, isSample: true, liveValue: "" }),
    image("image3", "Phone photo 3 (optional)", "/themes/lacelle/img/gallery-installed-478.webp"),
    text("image3Alt", "Phone photo 3 description", "Installed glossy black hair portrait", { isDemo: true, isSample: true, liveValue: "" }),
  ],
};

const productShelf: ThemeSectionDefinition = {
  id: "product_shelf",
  type: "product_shelf",
  label: "Product shelf",
  description: "Four-across product row showing real store products, prices and stock.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    text("heading", "Optional heading", ""),
    { key: "categoryId", label: "Show products from category", type: "category_pick", defaultValue: "" },
    { key: "productIds", label: "Or hand-pick products", type: "product_multi", defaultValue: [] },
    num("limit", "Number of products", 4, { min: 2, max: 12 }),
    {
      key: "columns",
      label: "Products per row on computers",
      type: "select",
      defaultValue: "4",
      options: [
        { label: "3", value: "3" },
        { label: "4", value: "4" },
      ],
    },
    flag("hideSoldOut", "Hide sold-out products", false),
    text("soldOutLabel", "Sold-out label", "Sold out"),
    text("viewAllLabel", "View all link text (optional)", ""),
    link("viewAllLink", "View all link", "/collections/all"),
  ],
};

const latestPosts: ThemeSectionDefinition = {
  id: "latest_posts",
  type: "latest_posts",
  label: "Latest posts",
  description: "Blog stories on the homepage. Shown only on plans with the blog.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    text("heading", "Heading", "The Hair Journal", { isDemo: true, isSample: true, liveValue: "Journal" }),
    num("limit", "Number of posts", 3, { min: 1, max: 6 }),
    {
      key: "order",
      label: "Post order",
      type: "select",
      defaultValue: "newest",
      options: [
        { label: "Newest first", value: "newest" },
        { label: "Oldest first", value: "oldest" },
      ],
    },
    text("viewAllLabel", "View all link text", "Read all posts"),
  ],
};

const newsletter: ThemeSectionDefinition = {
  id: "newsletter",
  type: "lacelle_newsletter",
  label: "Newsletter",
  description: "Centred mailing list sign-up with mixed-style heading and outlined email input.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    text("headingLine1", "Heading, plain word", "the", { isDemo: true, isSample: true, liveValue: "join" }),
    text("headingScript", "Heading, handwritten pink word", "Lacelle", { isDemo: true, isSample: true, liveValue: "Our" }),
    text("headingInitial", "Heading, large first letter", "L", { isDemo: true, isSample: true, liveValue: "L" }),
    text("headingCaps", "Heading, rest of the word in capitals", "ETTER", { isDemo: true, isSample: true, liveValue: "IST" }),
    text("subtext", "Line under the heading", "New textures, restocks and hair notes in your inbox", { isDemo: true, isSample: true, liveValue: "Sign up for updates." }),
    text("placeholder", "Email box text", "Email address"),
    text("buttonLabel", "Button label (screen readers)", "Sign up"),
    text("successText", "Message after sign-up", "Thank you for signing up."),
    text("errorText", "Message for a wrong email", "Please enter a valid email address."),
  ],
};

const productPage: ThemeSectionDefinition = {
  id: "product_page",
  type: "product_page",
  label: "Product page",
  description: "Gallery, variant selectors, buttons, information rows, reviews and Pairs with shelf.",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    flag("showBreadcrumb", "Show Home / Shop path", true),
    text("homeLabel", "Home word", "Home"),
    text("shopLabel", "Shop word", "Shop"),
    text("addToCartLabel", "Add button", "Add to bag"),
    text("addingLabel", "Adding label", "Adding..."),
    flag("showBuyNow", "Show Buy now button", true),
    text("buyNowLabel", "Buy now button", "Buy now"),
    flag("showLengthGuide", "Show length guide link", true),
    text("lengthGuideLabel", "Length guide link", "Length guide"),
    text("quantityLabel", "Quantity label", "Quantity"),
    text("soldOutLabel", "Sold-out label", "Sold out"),
    text("soldOutNote", "Sold-out message", "This style is sold out."),
    text("chooseOptionLabel", "Choose option prompt ({option} is the name)", "Select {option}"),
    flag("showThumbs", "Show thumbnail photos", true),
    flag("showPhotoCount", "Show photo count on phones", true),
    text("swipeLabel", "Swipe hint on phones", "Swipe"),
    flag("stickyBarOnPhone", "Show sticky buy bar on phones", true),
    text("relatedHeading", "Pairs with heading", "Pairs with"),
    text("reviewsHeading", "Customer reviews heading", "Customer reviews"),
    {
      key: "rows",
      label: "Information rows",
      type: "repeater",
      maxItems: 8,
      defaultValue: SAMPLE_PRODUCT_ROWS,
      isDemo: true,
      isSample: true,
      hint: "Sample rows shown in preview. Edit them with your real product care, delivery and returns info before going live.",
      itemFields: [
        text("rowTitle", "Row title", ""),
        textarea("rowText", "Row text", ""),
        flag("rowOpen", "Open at the start", false),
      ],
    },
  ],
};

const shopPage: ThemeSectionDefinition = {
  id: "shop_page",
  type: "shop_page",
  label: "Shop page",
  description: "Catalogue heading, category filter tabs, grid columns and empty message.",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    text("title", "Heading", "Shop"),
    text("allLabel", "All categories tab", "All"),
    {
      key: "columns",
      label: "Products per row on computers",
      type: "select",
      defaultValue: "4",
      options: [
        { label: "3", value: "3" },
        { label: "4", value: "4" },
      ],
    },
    text("soldOutLabel", "Sold-out label", "Sold out"),
    text("emptyHeading", "Empty heading", "No styles found"),
    text("emptyText", "Empty message", "Check back soon or try another category."),
  ],
};

const cartWords: ThemeSectionDefinition = {
  id: "cart_words",
  type: "cart_words",
  label: "Bag drawer",
  description: "Headings and buttons inside the shared sliding bag drawer.",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    text("title", "Bag heading", "Your bag"),
    text("emptyTitle", "Empty bag heading", "Your bag is empty"),
    text("emptyText", "Empty bag text", "Browse the collection to add styles to your bag."),
    text("continueLabel", "Keep shopping button", "Shop the collection"),
    text("subtotalLabel", "Subtotal label", "Subtotal"),
    text("totalLabel", "Total label", "Total"),
    text("totalBeforeDeliveryLabel", "Total before delivery label", "Total before delivery"),
    text("checkoutLabel", "Checkout button", "Checkout"),
    text("payingLabel", "Going to payment label", "Going to checkout..."),
    text("removeLabel", "Remove link", "Remove"),
    text("discountLabel", "Discount code label", "Discount code"),
    text("discountPlaceholder", "Discount code placeholder", "Code"),
    text("applyLabel", "Apply button", "Apply"),
  ],
};

const searchOverlay: ThemeSectionDefinition = {
  id: "search_overlay",
  type: "search_overlay",
  label: "Product search",
  description: "Drop-down search panel under the header.",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    text("heading", "Heading", "Search"),
    text("placeholder", "Search placeholder", "Search bundles, wigs, accessories...", { isDemo: true, isSample: true, liveValue: "Search..." }),
    text("emptyPrompt", "Prompt before typing", "Type to search the collection."),
    text("noResults", "No results message", "No matching styles found."),
    text("closeLabel", "Close button label", "Close search"),
    text("popularSearches", "Popular searches (comma separated)", "Straight, Body wave, Deep curl, Satin pouch", { isDemo: true, isSample: true, liveValue: "" }),
  ],
};

const footer: ThemeSectionDefinition = {
  id: "footer",
  type: "footer",
  label: "Footer",
  description: "Three link columns, social icons, payment marks and copyright.",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    text("col1Heading", "Column 1 heading", "Shop"),
    {
      key: "col1Links",
      label: "Column 1 links",
      type: "repeater",
      maxItems: 6,
      isDemo: true,
      isSample: true,
      defaultValue: [
        { label: "All hair", link: "/collections/all" },
        { label: "Bundles", link: "/collections/bundles" },
        { label: "Wigs", link: "/collections/wigs" },
      ],
      itemFields: [text("label", "Text", ""), link("link", "Link", "")],
    },
    text("col2Heading", "Column 2 heading", "Help"),
    {
      key: "col2Links",
      label: "Column 2 links",
      type: "repeater",
      maxItems: 6,
      isDemo: true,
      isSample: true,
      defaultValue: [
        { label: "Contact", link: "/contact" },
        { label: "Delivery", link: "/delivery" },
        { label: "Returns", link: "/returns" },
      ],
      itemFields: [text("label", "Text", ""), link("link", "Link", "")],
    },
    text("col3Heading", "Column 3 heading", "About"),
    {
      key: "col3Links",
      label: "Column 3 links",
      type: "repeater",
      maxItems: 6,
      isDemo: true,
      isSample: true,
      defaultValue: [
        { label: "Our story", link: "/about" },
        { label: "Wishlist", link: "/wishlist" },
      ],
      itemFields: [text("label", "Text", ""), link("link", "Link", "")],
    },
    flag("showSocial", "Show social icons", true),
    flag("showPaymentIcons", "Show payment icons", true),
    text("copyrightText", "Copyright text (empty uses store name)", ""),
  ],
};

const productPageDefaults = Object.fromEntries(productPage.fields.map((f) => [f.key, f.defaultValue]));

const announcement = createAnnouncementBarSection({ defaultEnabled: false, defaultText: "" });

export const lacelleTheme: ThemeDefinition = {
  code: "lacelle",
  version: 1,
  name: "Lacelle",
  description: "An editorial hair studio storefront with lilac-white surfaces, Bodoni Moda serif headlines, Pinyon Script accents and blush-pink details.",
  typography: "editorial",
  supportsWishlist: true,
  supportsReviews: true,
  ownsAnnouncementBar: true,
  editableTokens: [
    { key: "background", label: "Page background", type: "color", defaultValue: "#FAF9FE" },
    { key: "surface", label: "White areas", type: "color", defaultValue: "#FFFFFF" },
    { key: "text", label: "Main text and dark buttons", type: "color", defaultValue: "#080809" },
    { key: "muted", label: "Quiet text", type: "color", defaultValue: "#5C5661" },
    { key: "accent", label: "Accent pink", type: "color", defaultValue: "#CE5B89" },
    { key: "accentText", label: "Text on accent", type: "color", defaultValue: "#FFFFFF" },
    { key: "border", label: "Lines", type: "color", defaultValue: "#D9D4DD" },
    { key: "headingFont", label: "Heading font", type: "font", defaultValue: "Bodoni Moda" },
    { key: "bodyFont", label: "Body font", type: "font", defaultValue: "Manrope" },
    { key: "labelFont", label: "Handwritten font", type: "font", defaultValue: "Pinyon Script" },
    {
      key: "radius",
      label: "Button corner roundness",
      type: "select",
      defaultValue: "0px",
      options: [
        { label: "Square (0px)", value: "0px" },
        { label: "Soft (2px)", value: "2px" },
        { label: "Slightly rounded (4px)", value: "4px" },
      ],
    },
  ],
  productPage: productPageDefaults as ThemeDefinition["productPage"],
  editableSections: [
    announcement,
    header,
    hero,
    marqueeStrip,
    categoryTiles,
    qualityBanner,
    faq,
    studioSocial,
    productShelf,
    latestPosts,
    newsletter,
    productPage,
    shopPage,
    cartWords,
    searchOverlay,
    footer,
  ],
};

export default lacelleTheme;
