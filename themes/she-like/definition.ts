/**
 * She Like: a bold fast-fashion store theme (white and grey, hot-pink accent, didone headlines, square corners).
 * Built on the shop kit. This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import { accountFields } from "@/lib/themes/sectionBuilders";
import { createAnnouncementBarSection, createNewsletterSection } from "@/lib/themes/sectionBuilders";
import type { EditorPageType, ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/she-like";

const base = createShopKitTheme({
  code: "she-like",
  name: "She Like",
  // Hidden from production until it has been reviewed.
  draft: true,
  tokens: {
    background: "#ffffff",
    surface: "#f5f5f6",
    text: "#101014",
    muted: "#6b6b75",
    accent: "#c90055",
    accentText: "#ffffff",
    border: "#e4e4e8",
    headingFont: "Bodoni Moda",
    bodyFont: "Inter",
    labelFont: "Inter",
    radius: 0,
    buttonStyle: "solid",
  },
  content: {
    announcement: "",
    logoText: "She Like",
    heroPanels: [],
    slider: { eyebrow: "", heading: "", linkLabel: "" },
    collections: { eyebrow: "", heading: "", tiles: [] },
    menuPanels: [],
    sizeGuide: {
      columns: "UK, Bust (in), Waist (in), Hips (in)",
      rows: [
        { size: "6", values: "32, 24, 34" },
        { size: "8", values: "34, 26, 36" },
        { size: "10", values: "36, 28, 38" },
        { size: "12", values: "38, 30, 40" },
        { size: "14", values: "40, 32, 42" },
        { size: "16", values: "42, 34, 44" },
      ],
      fitHeading: "",
      fitNotes: "Sample measurements for the demo.",
    },
    specs: { heading: "", rows: [] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const area = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "textarea", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });
const image = (key: string, label: string, defaultValue = ""): ThemeFieldDefinition => ({ key, label, type: "image", defaultValue });
const flag = (key: string, label: string, defaultValue = true): ThemeFieldDefinition => ({ key, label, type: "boolean", defaultValue });
const count = (key: string, label: string, defaultValue: number, min = 1, max = 24): ThemeFieldDefinition => ({ key, label, type: "number", defaultValue, min, max });

/** Sample words or facts: a live store shows `liveValue` (nothing by default) until the owner changes them. */
const sample = (field: ThemeFieldDefinition, liveValue = ""): ThemeFieldDefinition => ({
  ...field,
  isDemo: true,
  isSample: true,
  ...(liveValue ? { liveValue } : {}),
});
/** Generic sample content a live store shows too (photos, descriptions). */
const shown = (field: ThemeFieldDefinition): ThemeFieldDefinition => {
  const { isDemo: _demo, liveValue: _live, ...rest } = field;
  return { ...rest, isSample: true };
};

const section = (
  id: string,
  label: string,
  description: string,
  fields: ThemeFieldDefinition[],
  extra: Partial<ThemeSectionDefinition> = {}
): ThemeSectionDefinition => ({
  id,
  type: id,
  label,
  description,
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields,
  ...extra,
});

const block = { supportsToggle: true, reorderable: true };
const home = { pages: ["home"] as EditorPageType[] };

const announcement = ((): ThemeSectionDefinition => {
  const s = createAnnouncementBarSection({ defaultText: "The matching set edit", defaultLinkLabel: "Explore", defaultLinkUrl: "/collections/all" });
  return {
    ...s,
    fields: s.fields.map((f) => (f.key === "text" || f.key === "linkLabel" ? sample(f, f.key === "text" ? "Explore the new drop" : "Shop now") : f)),
  };
})();

const header = section(
  "header",
  "Header",
  "Store name, search and the bag. The menu itself is in Dashboard > Menus",
  [
    sample(text("logoText", "Store name (empty uses your store name)", "She Like")),
    shown(text("searchPlaceholder", "Search box hint", "Search styles")),
    text("searchLabel", "Search (read aloud)", "Search"),
    text("bagLabel", "Bag (read aloud)", "Bag"),
    text("wishlistLabel", "Wishlist word", "Wishlist"),
    text("menuLabel", "Phone menu button (read aloud)", "Menu"),
    text("closeLabel", "Phone menu close button (read aloud)", "Close"),
    text("navHomeLabel", "Default menu: Home (used until you build a menu)", "Home"),
    text("navShopLabel", "Default menu: Shop all", "Shop all"),
    text("navCollectionsLabel", "Default menu: Collections", "Collections"),
    text("navFaqLabel", "Default menu: FAQ", "FAQ"),
    text("navContactLabel", "Default menu: Contact", "Contact"),
    flag("showWishlist", "Show the wishlist heart"),
    ...accountFields(),
  ],
  { supportsToggle: false }
);

const hero = section(
  "shelike_hero",
  "Hero",
  "Big photo with a headline, script words and one button",
  [
    shown(image("image", "Photo (computer)", `${IMG}/hero/desktop.jpg`)),
    shown(image("mobileImage", "Photo (phone, optional)", `${IMG}/hero/mobile.jpg`)),
    shown(text("imageAlt", "Photo description (for screen readers)", "Two friends in matching sets on a brass staircase")),
    text("ariaLabel", "Section name (read aloud)", "Featured"),
    shown(text("monogram", "Monogram letters (empty hides them)", "SL")),
    shown(text("line1", "Headline, first line", "DOUBLE")),
    shown(text("line2", "Headline, second line", "TAKE.")),
    shown(text("sub", "Line under the headline", "MATCHING FITS. BIG ENERGY.")),
    shown(text("script", "Script words", "for the group chat")),
    shown(text("buttonLabel", "Button words", "SHOP MATCHING SETS")),
    link("buttonLink", "Button link", "/collections/all"),
  ],
  { ...block, ...home }
);

const ROW_DEFAULTS: Array<{ title: string; live: string; anchor: string; offset: number; on: boolean }> = [
  { title: "MATCHING SETS", live: "NEW IN", anchor: "matching-sets", offset: 0, on: true },
  { title: "BODYCON & MINI DRESSES", live: "LATEST STYLES", anchor: "dresses", offset: 4, on: true },
  { title: "JEANS", live: "MORE TO LOVE", anchor: "denim", offset: 8, on: true },
  { title: "GOING-OUT TOPS", live: "JUST LANDED", anchor: "going-out-tops", offset: 12, on: true },
  { title: "ROW FIVE", live: "ROW FIVE", anchor: "row-5", offset: 16, on: false },
  { title: "ROW SIX", live: "ROW SIX", anchor: "row-6", offset: 20, on: false },
];

const collectionRow = (n: number): ThemeSectionDefinition => {
  const d = ROW_DEFAULTS[n - 1];
  return section(
    `collection_${n}`,
    `Product row ${n}`,
    "A heading, a View all link and a row of products. Switch rows on or off and drag them to reorder",
    [
      sample(text("title", "Heading", d.title), d.live),
      text("anchorId", "Link anchor (letters and dashes)", d.anchor),
      { key: "source", label: "Which products", type: "select", defaultValue: "latest", options: [
        { label: "Newest products (automatic)", value: "latest" },
        { label: "One category", value: "category" },
        { label: "Choose products", value: "manual" },
      ] },
      { key: "categoryId", label: "Category", type: "category_pick", visibleWhen: { field: "source", equals: "category" } },
      { key: "productIds", label: "Products, in order", type: "product_multi", defaultValue: [], visibleWhen: { field: "source", equals: "manual" } },
      { ...count("offset", "Skip this many newest products", d.offset, 0, 60), visibleWhen: { field: "source", equals: "latest" } },
      count("limit", "How many products", 4, 1, 8),
      text("viewAllLabel", "View all link words (empty hides it)", "View all"),
      link("viewAllUrl", "View all link (empty uses the category or the whole shop)", ""),
    ],
    { type: "shelike_collection", ...block, ...home, defaultEnabled: d.on }
  );
};

const promoBanner = (n: number): ThemeSectionDefinition =>
  section(
    `promo_${n}`,
    `Promo banner ${n}`,
    "A wide photo with script words, a headline and one button",
    [
      shown(image("image", "Photo (computer)", n === 1 ? `${IMG}/promo/desktop.jpg` : "")),
      shown(image("mobileImage", "Photo (phone, optional)", n === 1 ? `${IMG}/promo/mobile.jpg` : "")),
      shown(text("imageAlt", "Photo description (for screen readers)", n === 1 ? "Two friends dressed up for a night out" : "")),
      shown(text("script", "Script words", n === 1 ? "plans? say less" : "")),
      shown(text("line1", "Headline, first line", n === 1 ? "DRESS UP." : "")),
      shown(text("line2", "Headline, second line", n === 1 ? "GO OUT." : "")),
      shown(text("sub", "Line under the headline", n === 1 ? "BIG NIGHT. BIG LOOK." : "")),
      shown(text("buttonLabel", "Button words", n === 1 ? "SHOP DRESSES" : "")),
      link("buttonLink", "Button link", "/collections/all"),
    ],
    { type: "shelike_promo", ...block, ...home, defaultEnabled: n === 1 }
  );

const ticker = section(
  "shelike_ticker",
  "Scrolling strip",
  "Short words that scroll across the page",
  [
    {
      key: "items",
      label: "Words in the strip",
      type: "repeater",
      maxItems: 8,
      itemFields: [text("text", "Words", "")],
      isSample: true,
      defaultValue: [{ text: "SHOP THE DROP" }, { text: "FIND YOUR FIT" }, { text: "NEW STYLES" }],
    },
    count("accentItem", "Which item is pink (0 for none)", 2, 0, 8),
    count("seconds", "Seconds for one pass (higher is slower)", 30, 10, 120),
    text("ariaLabel", "Section name (read aloud)", "Store news"),
  ],
  { type: "shelike_ticker", ...block, ...home }
);

const categories = section(
  "shelike_categories",
  "Shop by category",
  "Photo tiles that lead to your categories",
  [
    shown(text("title", "Heading", "SHOP BY CATEGORY")),
    {
      key: "tiles",
      label: "Tiles",
      type: "repeater",
      maxItems: 8,
      itemFields: [
        { key: "categoryId", label: "Category", type: "category_pick" },
        text("title", "Title (empty uses the category name)", ""),
        image("image", "Photo (empty uses the category photo)"),
        link("link", "Link (empty goes to the category)", ""),
      ],
      defaultValue: [],
      hint: "Pick a category for each tile. With none picked, the store's categories show.",
    },
  ],
  { type: "shelike_categories", ...block, ...home }
);

const newsletter = ((): ThemeSectionDefinition => {
  const s = createNewsletterSection({
    defaultHeading: "GET FIRST DIBS.",
    defaultSubheading: "New drops, straight to your inbox.",
    extraFields: [
      text("placeholder", "Email box hint", "Email address"),
    ],
  });
  return {
    ...s,
    ...block,
    ...home,
    // Empty colours: the design's own light band and ink words, drawn by the theme's tokens.
    fields: s.fields.map((f) =>
      f.key === "buttonLabel" ? { ...f, defaultValue: "SIGN UP" } : f.key === "backgroundColor" || f.key === "textColor" ? { ...f, defaultValue: "" } : f
    ),
  };
})();

const footerLinks = (rows: Array<[string, string]>): ThemeFieldDefinition["defaultValue"] => rows.map(([label, link]) => ({ label, link }));
const linkColumn = (n: number, title: string, rows: Array<[string, string]>): ThemeFieldDefinition[] => [
  text(`col${n}Title`, `Column ${n} title`, title),
  {
    key: `col${n}Links`,
    label: `Column ${n} links`,
    type: "repeater",
    maxItems: 8,
    itemFields: [{ ...text("label", "Link words", ""), isSample: true }, link("link", "Link", "")],
    isSample: true,
    defaultValue: footerLinks(rows),
  },
];

const footer = section(
  "footer",
  "Footer",
  "Three link columns, a social column and the small print",
  [
    // Empty: the Shop column lists the store's own categories until the owner picks links.
    ...linkColumn(1, "Shop", []),
    ...linkColumn(2, "Help", [
      ["FAQ", "/faq"],
      ["Delivery & returns", "/shipping-and-returns"],
      ["Contact", "/contact"],
    ]),
    ...linkColumn(3, "About", [
      ["About us", "/about"],
      ["Terms", "/terms"],
      ["Privacy Policy", "/privacy-policy"],
    ]),
    text("col4Title", "Column 4 title (social links)", "Social"),
    flag("socialColumn", "Show the social links column (links come from Dashboard > Settings)"),
    sample(text("brandName", "Store name in the small print (empty uses your store name)", "She Like")),
    sample(text("copyrightText", "Small print (empty uses the store name)", "© 2026 She Like")),
    sample(text("region", "Country and currency line (empty hides it)", "United Kingdom · GBP")),
  ],
  { supportsToggle: true, reorderable: false }
);

const searchWords = section(
  "search_overlay",
  "Search",
  "The sheet that opens from the search bar",
  [
    text("title", "Heading", "SEARCH"),
    shown(text("popular", "Popular searches, separated by commas (empty shows your categories)", "Matching sets, Dresses, Jeans, Going-out tops")),
    text("popularHeading", "Popular searches heading", "Popular searches"),
    text("categoriesHeading", "Heading when there are no popular searches", "Shop by category"),
    text("emptyText", "No results words", "No results for that search."),
    text("emptyButton", "No results button", "SHOP NEW IN"),
    shown(image("emptyImage", "No results picture", `${IMG}/empty-states/empty-search.svg`)),
  ],
  { supportsToggle: false, reorderable: false }
);

const productCards = section("product_cards", "Product cards", "Tags, hearts and colour dots on every product", [
  text("newLabel", "Tag on a new product", "NEW"),
  text("saveLabel", "Save heart (read aloud)", "Save"),
  text("removeLabel", "Saved heart (read aloud)", "Remove"),
  text("toWishlistLabel", "Ending of the save words", "to wishlist"),
  text("fromWishlistLabel", "Ending of the remove words", "from wishlist"),
  sample(text("signupNote", "Newsletter: message after sign-up in previews", "You are on the list. Demo only, nothing was sent.")),
  {
    key: "swatches",
    label: "Colour dots",
    type: "repeater",
    itemFields: [text("name", "Colour name, as on the product", ""), text("colour", "Colour code, such as #596579", "")],
    defaultValue: [],
    maxItems: 40,
    hint: "Common colour names already have a dot. Add your own colour names here.",
  },
]);

const collectionPage = section("collection_page", "Shop page", "Heading and sorting of the shop and category pages", [
  text("homeLabel", "Breadcrumb: home", "Home"),
  text("breadcrumbLabel", "Breadcrumb (read aloud)", "Breadcrumb"),
  text("title", "Heading of the whole catalogue", "SHOP ALL"),
  text("countOne", "One product ({count})", "{count} item"),
  text("countMany", "Several products ({count})", "{count} items"),
  text("sortLabel", "Sort control", "Sort by"),
  text("sortFeaturedLabel", "Sort: your own order", "Featured"),
  text("sortNewestLabel", "Sort: newest", "Newest"),
  text("sortLowLabel", "Sort: cheapest first", "Price: low to high"),
  text("sortHighLabel", "Sort: dearest first", "Price: high to low"),
  text("emptyText", "Nothing to show", "Nothing here yet."),
], {});

const wishlistWords = section("wishlist_words", "Wishlist page", "Heading and empty state of the saved items page", [
  text("title", "Heading", "WISHLIST"),
  text("emptyText", "Nothing saved yet", "Nothing saved yet."),
  text("emptyButton", "Button on the empty page", "SHOP NEW IN"),
  shown(image("emptyImage", "Empty page picture", `${IMG}/empty-states/empty-wishlist.svg`)),
], {});

const productPage = section(
  "product_page",
  "Product page words",
  "Words around the photos, options and buy button",
  [
    text("homeLabel", "Breadcrumb: home", "Home"),
    text("shopLabel", "Breadcrumb: shop (no category)", "Shop"),
    text("breadcrumbLabel", "Breadcrumb (read aloud)", "Breadcrumb"),
    text("addToCartLabel", "Add button", "ADD TO BAG"),
    text("soldOutLabel", "Sold out word", "Sold out"),
    text("saveLabel", "Save heart", "Save"),
    text("removeLabel", "Saved heart", "Remove"),
    text("colourName", "Heading above colours", "Colour"),
    text("sizeName", "Heading above sizes", "Size"),
    text("sizeGuideLabel", "Size guide link", "Size guide"),
    text("closeLabel", "Close word", "Close"),
    text("photosLabel", "Photos (read aloud)", "Product photos"),
    text("photoLabel", "One photo (read aloud)", "Photo"),
    text("previousLabel", "Previous photo arrow (read aloud)", "Previous photo"),
    text("nextLabel", "Next photo arrow (read aloud)", "Next photo"),
    text("zoomLabel", "Zoom button (read aloud)", "Zoom photo"),
    text("imageAlt", "Photo description ({product} is the name, {number} the photo)", "{product}"),
    sample(text("noteTitle", "Delivery note: title (empty hides the note)", "UK standard delivery"), ""),
    sample(text("noteText", "Delivery note: words", "£3.95 · Free standard delivery from £75"), ""),
    text("detailsHeading", "Details heading", "Details"),
    text("fabricHeading", "Fabric heading", "Fabric and care"),
    text("deliveryHeading", "Delivery heading", "Delivery and returns"),
    sample(text("similarHeading", "Similar styles heading (empty hides the block)", "SHOP SIMILAR STYLES"), "SHOP SIMILAR STYLES"),
    text("similarButton", "Similar styles button", "SHOP SIMILAR"),
    link("similarLink", "Similar styles button link (empty uses the shop)", ""),
    text("reviewsHeading", "Reviews heading", "REVIEWS"),
    text("reviewCountOne", "One review ({count})", "{count} review"),
    text("reviewCountMany", "Several reviews ({count})", "{count} reviews"),
    text("relatedHeading", "Related products heading", "YOU MAY ALSO LIKE"),
    sample(text("sampleRating", "Sample rating (previews only)", "5.0")),
    sample(text("sampleCountLabel", "Sample review count (previews only)", "2 sample reviews")),
    {
      key: "sampleReviews",
      label: "Sample reviews (previews only; real reviews replace them)",
      type: "repeater",
      maxItems: 4,
      itemFields: [text("name", "Name line", ""), text("title", "Title", ""), area("body", "Words", ""), image("photo", "Photo (optional)")],
      isDemo: true,
      isSample: true,
      defaultValue: [
        { name: "Cherry red · UK 10", title: "Sample review 1", body: "Example of a review with a photo.", photo: `${IMG}/product/cherry-ruched-mini/example-review.jpg` },
        { name: "Cherry red · UK 12", title: "Sample review 2", body: "Example of a review without a photo.", photo: "" },
      ],
    },
  ],
  { pages: ["product"], previewPage: "product" }
);

const sizeGuide = ((): ThemeSectionDefinition => {
  const s = base.editableSections!.find((x) => x.id === "size_guide")!;
  return { ...s, fields: s.fields.filter((f) => f.key !== "fitHeading") };
})();

const cartWords = section(
  "cart_words",
  "Bag page and Added to bag panel",
  "Words on the bag page and in the panel that opens after Add to bag",
  [
    text("title", "Bag page heading", "MY BAG"),
    text("itemsOne", "One item ({count})", "{count} item"),
    text("itemsMany", "Several items ({count})", "{count} items"),
    text("emptyTitle", "Empty bag words", "Your bag is empty."),
    text("emptyButton", "Empty bag button", "SHOP NEW IN"),
    shown(image("emptyImage", "Empty bag picture", `${IMG}/empty-states/she-like-bag-art.svg`)),
    text("freeUnlockedText", "Free delivery reached (previews)", "You've unlocked free standard delivery"),
    text("freeRemainingText", "Free delivery not yet reached ({amount}, previews)", "You're {amount} away from free shipping"),
    text("progressLabel", "Free delivery bar (read aloud)", "Progress to free shipping"),
    text("sizeLabel", "Size box", "Size"),
    text("colourLabel", "Colour box", "Colour"),
    text("quantityLabel", "Quantity (read aloud)", "Quantity"),
    text("decreaseLabel", "Less button (read aloud)", "Decrease quantity"),
    text("increaseLabel", "More button (read aloud)", "Increase quantity"),
    text("removeLabel", "Remove", "Remove"),
    text("moveLabel", "Move to wishlist", "Move to wishlist"),
    text("noteLabel", "Order note", "Order note"),
    text("addMoreLabel", "Add items link", "+ Add items"),
    text("alsoHeading", "You may also like heading", "YOU MAY ALSO LIKE"),
    text("summaryHeading", "Summary heading", "ORDER SUMMARY"),
    text("promoLabel", "Promo code heading", "Promo code"),
    text("promoPlaceholder", "Promo box hint", "Enter code"),
    text("applyLabel", "Apply button", "APPLY"),
    text("promoEmptyText", "Apply with no code", "Enter a promo code first."),
    text("promoInvalidText", "Code not valid ({code} is the sample code, previews)", "That code isn't valid. Try {code}."),
    text("subtotalLabel", "Subtotal", "Subtotal"),
    text("discountLabel", "Discount row", "Promo discount"),
    text("deliveryHeading", "Delivery heading", "Delivery"),
    text("freeLabel", "Free word", "Free"),
    text("totalLabel", "Total", "Total"),
    text("calculatingLabel", "While the total is worked out", "Calculating"),
    text("chooseDeliveryText", "Before a delivery option is chosen", "Choose a delivery option to continue."),
    text("checkoutLabel", "Checkout button", "PROCEED TO CHECKOUT"),
    text("termsIntro", "Line above the legal links", "By checking out, you agree to our"),
    text("termsLabel", "Terms link words", "Terms"),
    link("termsLink", "Terms page (empty hides it)", "/terms"),
    text("andLabel", "Word between the links", "and"),
    text("privacyLabel", "Privacy link words", "Privacy Policy"),
    link("privacyLink", "Privacy page (empty hides it)", "/privacy-policy"),
    text("addedTitle", "Added to bag: heading", "Added to bag"),
    text("closeLabel", "Added to bag: close (read aloud)", "Close"),
    text("viewBagLabel", "Added to bag: bag button", "VIEW BAG"),
    text("checkoutShortLabel", "Added to bag: checkout button", "CHECKOUT"),
    sample({ key: "sampleProductIds", label: "Sample bag lines (previews only)", type: "product_multi", defaultValue: [] }),
    sample(text("sampleFreeFrom", "Sample free delivery from (previews only)", "75")),
    sample(text("standardLabel", "Sample delivery 1 (previews only)", "Standard")),
    sample(text("standardNote", "Sample delivery 1 note", "3–5 working days")),
    sample(text("standardFee", "Sample delivery 1 price", "3.95")),
    sample(text("expressLabel", "Sample delivery 2", "Express")),
    sample(text("expressNote", "Sample delivery 2 note", "1–2 working days")),
    sample(text("expressFee", "Sample delivery 2 price", "6.95")),
    sample(text("samplePromoCode", "Sample promo code (previews only)", "DEMO5")),
    sample(text("samplePromoOff", "Sample promo takes off (previews only)", "5")),
    sample(text("samplePromoNote", "Sample promo note (previews only)", "Demo code applied")),
  ],
  { pages: ["cart"], previewPage: "cart" }
);

const kit: ThemeDefinition = {
  ...base,
  // About, Contact, FAQ and Delivery & returns are made and published with plain wording, so the footer and menu links work at once.
  starterPages: ["About", "Contact", "FAQ", "Shipping & Returns", "Privacy Policy"],
  publishStarterPages: true,
  // "display": the design sets its own type scale.
  typography: "display",
  supportsWishlist: true,
  cartDrawer: {
    ...base.cartDrawer,
    orderNoteEnabled: false,
    freeDeliveryEnabled: true,
    freeDeliveryThreshold: 75,
    upsellEnabled: false,
  },
  editableSections: [
    announcement,
    header,
    hero,
    collectionRow(1),
    promoBanner(1),
    ticker,
    collectionRow(2),
    collectionRow(3),
    collectionRow(4),
    collectionRow(5),
    collectionRow(6),
    promoBanner(2),
    promoBanner(3),
    categories,
    newsletter,
    productPage,
    sizeGuide,
    cartWords,
    searchWords,
    productCards,
    collectionPage,
    wishlistWords,
    footer,
  ],
};

/** The product page's own defaults, so its wording is the same before and after the settings are read. */
const productPageDefaults = Object.fromEntries(
  kit.editableSections!.filter((s) => s.type === "product_page").flatMap((s) => s.fields.map((f) => [f.key, f.defaultValue]))
);

// The design has one full-width add button: no quantity box, no price inside it.
export const theme: ThemeDefinition = { ...kit, productPage: { ...productPageDefaults, showQuantity: false, showPriceInButton: false, showLowStockNote: false } as ThemeDefinition["productPage"] };
export const sheLikeTheme = theme;
export default theme;
