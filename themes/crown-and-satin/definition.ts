/**
 * Crown & Satin: a hair and wigs store theme (white, black and soft grey, Jost, square corners).
 * Built on the shop kit. This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import { accountFields } from "@/lib/themes/sectionBuilders";
import type { EditorPageType, ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/crown-and-satin";

const base = createShopKitTheme({
  code: "crown-and-satin",
  name: "Crown & Satin",
  description: "A bright, elegant hair and wigs store with a full-width photo, moving strips, best sellers and a look collage.",
  tokens: {
    background: "#ffffff",
    surface: "#f3f3f3",
    text: "#000000",
    muted: "#404040",
    accent: "#000000",
    accentText: "#ffffff",
    border: "#e6e6e6",
    headingFont: "Jost",
    bodyFont: "Jost",
    labelFont: "Jost",
    radius: 0,
    buttonStyle: "solid",
  },
  content: {
    announcement: "",
    logoText: "CROWN & SATIN",
    heroPanels: [],
    slider: { eyebrow: "", heading: "", linkLabel: "" },
    collections: { eyebrow: "", heading: "", tiles: [] },
    menuPanels: [],
    sizeGuide: { columns: "", rows: [], fitHeading: "", fitNotes: "" },
    specs: { heading: "", rows: [] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const area = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "textarea", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });
const image = (key: string, label: string, defaultValue = ""): ThemeFieldDefinition => ({ key, label, type: "image", defaultValue });
const flag = (key: string, label: string, defaultValue = true): ThemeFieldDefinition => ({ key, label, type: "boolean", defaultValue });
const count = (key: string, label: string, defaultValue: number, min = 1, max = 24): ThemeFieldDefinition => ({ key, label, type: "number", defaultValue, min, max });
const choose = (key: string, label: string, defaultValue: string, options: Array<[string, string]>): ThemeFieldDefinition => ({
  key,
  label,
  type: "select",
  defaultValue,
  options: options.map(([value, name]) => ({ value, label: name })),
});
const repeater = (key: string, label: string, maxItems: number, itemFields: ThemeFieldDefinition[], defaultValue: Array<Record<string, unknown>>): ThemeFieldDefinition => ({
  key,
  label,
  type: "repeater",
  maxItems,
  itemFields,
  defaultValue,
  isSample: true,
});

/** Sample words or facts: a live store shows `liveValue` (nothing by default) until the owner changes them. */
const sample = (field: ThemeFieldDefinition, liveValue = ""): ThemeFieldDefinition => ({
  ...field,
  isDemo: true,
  isSample: true,
  ...(liveValue ? { liveValue } : {}),
});
/** Sample content a live store shows too (photos, brand-neutral words). */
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
const onProduct = { pages: ["product"] as EditorPageType[], previewPage: "product" as EditorPageType };

const announcement = section(
  "announcement_bar",
  "Announcement bar",
  "The thin bar above the header. Messages take turns, with arrows to move between them",
  [
    repeater("messages", "Messages", 6, [text("text", "Message", ""), link("link", "Link (optional)", "")], [
      { text: "NEW ARRIVALS ARE HERE", link: "/collections/all" },
      { text: "FIND YOUR PERFECT LENGTH", link: "/collections/all" },
      { text: "WIGS, EXTENSIONS & ACCESSORIES", link: "/collections/all" },
    ]),
    flag("rotate", "Change messages by itself"),
    count("seconds", "Seconds each message shows", 5, 3, 20),
    flag("showArrows", "Show the arrows"),
    text("previousLabel", "Back arrow (read aloud)", "Previous message"),
    text("nextLabel", "Next arrow (read aloud)", "Next message"),
  ],
  { supportsToggle: true }
);

const header = section("header", "Header", "Logo, search, account, wishlist and the bag. The menu itself is in Dashboard > Menus", [
  image("logoImage", "Logo image (empty uses the store name)"),
  sample(text("logoText", "Store name (empty uses your store name)", "CROWN & SATIN")),
  flag("showWishlist", "Show wishlist"),
  ...accountFields(),
  text("navHomeLabel", "Default menu: Home (used until you build a menu)", "Home"),
  text("navShopLabel", "Default menu: Shop", "Shop"),
  text("navAllLabel", "Default menu: Shop all", "Shop All"),
  text("navFaqLabel", "Default menu: FAQs", "FAQs"),
  text("navAboutLabel", "Default menu: About", "About"),
  text("navBlogLabel", "Default menu: Blog (blog plans only)", "Blog"),
  text("navContactLabel", "Default menu: Contact", "Contact"),
  text("menuLabel", "Phone menu button (read aloud)", "Open menu"),
  text("closeLabel", "Close button (read aloud)", "Close menu"),
  text("searchLabel", "Search (read aloud)", "Search"),
  text("accountAria", "Account (read aloud)", "Account"),
  text("loginLabel", "Log in link in the phone menu", "LOG IN"),
  text("bagLabel", "Bag (read aloud)", "Bag"),
  text("wishlistLabel", "Wishlist word", "Wishlist"),
]);

const hero = section(
  "crown_hero",
  "Hero",
  "Full-width photo with a headline and one button",
  [
    shown(image("image", "Photo (computer)", `${IMG}/hero-desktop.webp`)),
    shown(image("mobileImage", "Photo (phone, optional)", `${IMG}/hero-mobile.webp`)),
    shown(text("imageAlt", "Photo description (for screen readers)", "Close portrait featuring long chestnut waves")),
    shown(area("heading", "Headline", "EMBRACE YOUR CROWN WITH CONFIDENCE")),
    shown(text("buttonLabel", "Button words", "Shop all")),
    link("buttonLink", "Button link", "/collections/all"),
    choose("position", "Where the words sit", "center", [["left", "Left"], ["center", "Middle"], ["right", "Right"]]),
  ],
  { ...block, ...home }
);

const strip = (n: 1 | 2 | 3, words: string, icon: string) =>
  section(
    `crown_strip${n}`,
    `Moving strip ${n}`,
    "Words that slide across the page, with a small icon between them",
    [
      shown(text("words", "Words", words)),
      choose("icon", "Icon between the words", icon, [["heart", "Heart"], ["star", "Star"], ["diamond", "Diamond"], ["none", "No icon"]]),
      count("speed", "Seconds for one full pass (higher is slower)", 34, 10, 120),
    ],
    { ...block, ...home }
  );

const tiles = section(
  "crown_tiles",
  "Category tiles",
  "Square photos that lead to your categories. A category with no products leads to all products",
  [
    {
      ...repeater(
        "tiles",
        "Tiles",
        6,
        [
          { key: "category", label: "Category", type: "category_pick" },
          image("image", "Photo", ""),
          text("label", "Label (empty uses the category name)", ""),
        ],
        [
          { label: "WIGS", image: `${IMG}/tile-wigs.webp` },
          { label: "HAIR EXTENSIONS", image: `${IMG}/tile-extensions.webp` },
          { label: "ACCESSORIES", image: `${IMG}/tile-accessories.webp` },
        ]
      ),
    },
  ],
  { ...block, ...home }
);

const bestsellers = section(
  "crown_bestsellers",
  "Best sellers",
  "A heading and a row of products",
  [
    shown(text("title", "Heading", "SHOP BEST SELLERS")),
    shown(text("sub", "Line under the heading (optional)", "FIND THE ONE THAT FEELS LIKE YOU")),
    choose("source", "Which products", "latest", [["latest", "Newest products (automatic)"], ["category", "One category"], ["manual", "Choose products"]]),
    { key: "categoryId", label: "Category", type: "category_pick", visibleWhen: { field: "source", equals: "category" } },
    { key: "productIds", label: "Products, in order", type: "product_multi", defaultValue: [], visibleWhen: { field: "source", equals: "manual" } },
    count("limit", "How many products", 4, 1, 12),
    flag("secondPhoto", "Show the second photo when the mouse is over a product"),
  ],
  { ...block, ...home }
);

const split = section(
  "crown_split",
  "Photo with text",
  "A photo beside a heading, a paragraph and a button",
  [
    shown(image("image", "Photo", `${IMG}/feature.webp`)),
    shown(text("imageAlt", "Photo description", "Long, glossy hair styled in soft waves")),
    shown(text("title", "Heading", "MADE FOR EVERY DAY")),
    shown(area("text", "Words", "Our collection of hair extensions and wigs focuses on thoughtful craftsmanship, soft natural texture, and effortless movement. From sleek straight lengths to full, springy curls, {brand} is designed for everyday polish and evening poise.")),
    shown(text("buttonLabel", "Button words", "More about us")),
    link("buttonLink", "Button link", "/about"),
    choose("imageSide", "Photo side (computer)", "left", [["left", "Left"], ["right", "Right"]]),
  ],
  { ...block, ...home }
);

const ICON_CHOICES: Array<[string, string]> = [["bubbles", "Speech bubbles"], ["stars", "Stars"], ["crown", "Crown"], ["heart", "Heart"], ["sparkle", "Sparkle"], ["shield", "Shield"]];

const values = section(
  "crown_values",
  "Three icon columns",
  "Up to four short points, each with an icon",
  [
    repeater(
      "items",
      "Columns",
      4,
      [choose("icon", "Icon", "stars", ICON_CHOICES), image("image", "Your own icon (optional, replaces the one above)"), text("title", "Heading", ""), area("text", "Words", "")],
      [
        { icon: "bubbles", title: "SERVICE", text: "From choosing your ideal texture to everyday styling guidance, we focus on a clear, calm experience at every step." },
        { icon: "stars", title: "QUALITY", text: "Human hair chosen for softness, natural sheen, and consistent movement across every length." },
        { icon: "crown", title: "EXPERIENCE", text: "Thoughtful cap construction, versatile textures, and timeless silhouettes made to feel natural from morning to evening." },
      ]
    ),
  ],
  { ...block, ...home }
);

const collage = section(
  "crown_collage",
  "Look collage",
  "Three photos and one card with words",
  [
    shown(image("image1", "First photo", `${IMG}/look-1.webp`)),
    shown(text("alt1", "First photo description", "Long straight hair seen from the side")),
    shown(image("image2", "Second photo", `${IMG}/look-2.webp`)),
    shown(text("alt2", "Second photo description", "Soft waves worn over one shoulder")),
    shown(image("image3", "Third photo", `${IMG}/look-3.webp`)),
    shown(text("alt3", "Third photo description", "Full curls in natural light")),
    shown(text("title", "Card heading", "CREATE YOUR PERFECT LOOK")),
    shown(area("text", "Card words", "From selecting textures to choosing colours and lengths")),
    shown(text("buttonLabel", "Button words", "Learn more")),
    link("buttonLink", "Button link", "/faq"),
    choose("cardPosition", "Where the card sits (computer)", "3", [["1", "First"], ["2", "Second"], ["3", "Third"], ["4", "Last"]]),
  ],
  { ...block, ...home }
);

const statement = section(
  "crown_statement",
  "Brand statement",
  "A centred heading and paragraph. {brand} becomes your store name",
  [
    shown(text("title", "Heading", "THE {brand} FEELING")),
    shown(area("text", "Words", "Great hair should feel effortless from the moment it settles on your shoulders. Every {brand} piece is shaped for soft movement, breathable comfort, and a natural finish that pairs seamlessly with your own style, whether you prefer understated everyday length or a dramatic evening silhouette.")),
  ],
  { ...block, ...home }
);

const featured = section(
  "crown_featured",
  "Featured product",
  "One product with its photo, price, quantity and an add button",
  [
    { key: "productId", label: "Product (empty shows your newest)", type: "product_pick" },
    text("quantityLabel", "Quantity word", "Quantity"),
    text("buttonLabel", "Add button words", "Add to cart"),
    text("viewLabel", "Link to the product page", "View full details"),
  ],
  { ...block, ...home }
);

const banner = section(
  "crown_banner",
  "Wide banner",
  "A full-width photo with words and a button in the middle",
  [
    shown(image("image", "Photo (computer)", `${IMG}/banner-evening.webp`)),
    shown(image("mobileImage", "Photo (phone, optional)")),
    shown(text("imageAlt", "Photo description", "Evening portrait with long, flowing hair")),
    shown(text("title", "Heading", "THE EVENING EDIT")),
    shown(text("line", "Line under the heading", "FALL INTO LUXURY")),
    shown(text("buttonLabel", "Button words", "SHOP NOW")),
    link("buttonLink", "Button link", "/collections/all"),
    count("darkness", "Photo darkness (0 to 70)", 30, 0, 70),
  ],
  { ...block, ...home }
);

// The page loads posts for a section with the id "latest_posts".
const journal = section(
  "latest_posts",
  "Latest posts",
  "Your newest blog posts. Blog posts need a plan with a blog; other stores do not show this block",
  [
    shown(text("title", "Heading", "CATCH UP ON THE BLOG")),
    count("limit", "How many posts", 3, 1, 6),
    repeater(
      "samples",
      "Sample posts (shown in the preview only, until you publish posts)",
      3,
      [image("image", "Photo"), text("title", "Title", ""), area("text", "Words", "")],
      [
        { image: `${IMG}/journal-1.webp`, title: "TIPS FOR LONG-LASTING BEAUTY", text: "Caring for wigs and extensions takes only a few calm habits. Wide-tooth detangling, low heat, and satin storage help preserve softness and sheen over time." },
        { image: `${IMG}/journal-2.webp`, title: "THE PERFECT WIG FOR YOUR FACE SHAPE", text: "Parting depth, soft face-framing layers, and subtle volume can shift your whole silhouette. Explore how straight, wavy, and curly profiles balance natural features." },
        { image: `${IMG}/journal-3.webp`, title: "TRENDING HAIRSTYLES FOR AUTUMN", text: "Cooler evenings call for glossy lengths, brushed-out body waves, and warm chestnut tones. Refresh your look with polished textures made for layered seasonal dressing." },
      ]
    ),
  ],
  { ...block, ...home, type: "crown_blog" }
);

const newsletter = section(
  "crown_newsletter",
  "Newsletter",
  "Email sign-up. Addresses are saved to your Subscribers",
  [
    shown(text("title", "Heading", "LET'S STAY IN TOUCH")),
    shown(text("sub", "Line under the heading", "Be the first to hear about new arrivals and seasonal edits.")),
    text("placeholder", "Email box hint", "Email"),
    text("buttonLabel", "Sign-up button (read aloud)", "Sign up"),
    text("successText", "Message after signing up", "Thank you for subscribing."),
    text("invalidText", "Message for a wrong email address", "Enter a valid email address"),
    text("consentText", "Consent line under the box (optional)", ""),
  ],
  { ...block, ...home }
);

const social = section(
  "crown_instagram",
  "Instagram row",
  "Up to six square photos",
  [
    shown(text("title", "Heading", "FOLLOW US ON INSTAGRAM")),
    repeater(
      "photos",
      "Photos",
      6,
      [image("image", "Photo"), link("link", "Link (optional)", ""), text("alt", "Photo description", "")],
      [1, 2, 3, 4, 5, 6].map((n) => ({ image: `${IMG}/social-${n}.webp`, link: "", alt: "Hair styling inspiration" }))
    ),
  ],
  { ...block, ...home }
);

const productPage = section(
  "product_page",
  "Product page words",
  "Words around the photos, options and buy buttons",
  [
    text("quantityLabel", "Quantity word", "Quantity"),
    text("inCartText", "How many are already in the cart ({count})", "({count} in cart)"),
    text("decreaseLabel", "Less button (read aloud)", "Decrease quantity"),
    text("increaseLabel", "More button (read aloud)", "Increase quantity"),
    text("addToCartLabel", "Add button", "Add to cart"),
    text("buyNowLabel", "Buy now button", "Buy it now"),
    text("soldOutLabel", "Sold out word", "Sold out"),
    text("unavailableLabel", "Unavailable word", "Unavailable"),
    text("saveLabel", "Save button", "Save to wishlist"),
    text("savedLabel", "Saved button", "Saved to wishlist"),
    text("zoomLabel", "Enlarge photo button (read aloud)", "Enlarge photo"),
    text("closeLabel", "Close enlarged photo (read aloud)", "Close"),
    text("photoLabel", "Photo button (read aloud)", "Photo"),
    text("relatedHeading", "Other products heading", "YOU MAY ALSO LIKE"),
  ],
  onProduct
);

const points = section(
  "crown_points",
  "Product highlights",
  "Three icons under the product words",
  [
    repeater("items", "Points", 3, [choose("icon", "Icon", "heart", ICON_CHOICES), text("title", "Words", "")], [
      { icon: "heart", title: "OUR CHOICE" },
      { icon: "sparkle", title: "SOFT FEEL" },
      { icon: "shield", title: "SECURE FIT" },
    ]),
  ],
  { supportsToggle: true, ...onProduct }
);

const goodToKnow = section(
  "crown_goodtoknow",
  "Good to know",
  "Three columns under the product",
  [
    shown(text("title", "Heading", "GOOD TO KNOW")),
    repeater("items", "Columns", 3, [text("title", "Heading", ""), area("text", "Words", "")], [
      { title: "FIT", text: "Designed for balanced everyday comfort with breathable bases, adjustable straps, or flat silicone-lined clips that sit discreetly against your natural hairline." },
      { title: "CARE", text: "Wash gently in lukewarm water with sulphate-free shampoo, detangle from ends to roots using a wide-tooth comb, and store on a stand or inside a breathable satin bag." },
      { title: "STYLING", text: "Human hair responds smoothly to gentle heat styling. Apply a lightweight heat protectant and keep tools on a low to medium setting to preserve softness." },
    ]),
  ],
  { supportsToggle: true, ...onProduct }
);

const addedPanel = section("crown_added", "Added to cart box", "The small box that opens after a product is added", [
  text("title", "Heading", "ITEM ADDED TO YOUR CART"),
  text("viewCartLabel", "View cart button ({count})", "View cart ({count})"),
  text("checkoutLabel", "Check out button", "Check out"),
  text("continueLabel", "Keep shopping link", "Continue shopping"),
  text("closeLabel", "Close (read aloud)", "Close"),
]);

const cartWords = section(
  "cart_words",
  "Cart page and cart drawer",
  "Words on the cart page and in the cart drawer",
  [
    text("title", "Heading", "YOUR CART"),
    text("continueLabel", "Keep shopping link", "Continue shopping"),
    text("productHead", "Cart page only: column: product", "Product"),
    text("quantityHead", "Cart page only: column: quantity", "Quantity"),
    text("totalHead", "Cart page only: column: total", "Total"),
    text("emptyTitle", "Empty cart heading", "YOUR CART IS EMPTY"),
    text("emptyText", "Empty drawer line", "Find the one that feels like you."),
    text("emptyButton", "Cart page only: empty cart button", "Continue shopping"),
    text("removeLabel", "Remove", "Remove"),
    text("decreaseLabel", "Cart page only: less button (read aloud, {product})", "Decrease {product}"),
    text("increaseLabel", "Cart page only: more button (read aloud, {product})", "Increase {product}"),
    text("subtotalLabel", "Subtotal", "Subtotal"),
    text("shippingLabel", "Cart page only: delivery row", "Delivery"),
    text("shippingLater", "Cart page only: delivery row, before checkout", "At checkout"),
    text("freeLabel", "Cart page only: free word", "Free"),
    text("deliveryHeading", "Cart page only: delivery choices heading", "Delivery"),
    text("postcodeLabel", "Cart page only: postcode box", "Postcode"),
    text("discountLabel", "Discount", "Discount code"),
    text("discountPlaceholder", "Code box hint", "Discount code"),
    text("applyLabel", "Apply button", "Apply"),
    text("noteLabel", "Cart page only: order note", "Order note"),
    text("totalLabel", "Total", "Estimated total"),
    text("totalBeforeDeliveryLabel", "Total before delivery", "Estimated total"),
    text("calculatingLabel", "Cart page only: while the total is worked out", "Calculating"),
    text("chooseDeliveryText", "Cart page only: before a delivery option is chosen", "Choose a delivery option to continue."),
    text("termsNote", "Cart page only: line under the total", "Discounts and delivery are calculated at checkout."),
    text("checkoutLabel", "Check out button", "Check out"),
    text("payingLabel", "While going to payment", "Going to payment"),
    sample(text("previewPromoText", "Preview message for a discount code", "Discount codes are not connected in this demo")),
    sample(text("previewCheckoutText", "Preview message for checkout", "Checkout is not connected in this demo")),
  ],
  { pages: ["cart"], previewPage: "cart" }
);

const searchWords = section("search_overlay", "Search", "The search panel", [
  shown(text("placeholder", "Search box hint", "Search wigs, extensions, textures...")),
  text("emptyText", "No results words", "No products match your search."),
  text("clearLabel", "Close search (read aloud)", "Close search"),
]);

const productCards = section("product_cards", "Product cards", "Words on product cards and swipe rows", [
  text("saveLabel", "Save heart (read aloud)", "Save to wishlist"),
  text("savedLabel", "Saved heart (read aloud)", "Saved to wishlist"),
  text("soldOutLabel", "Sold out", "Sold out"),
  text("previousLabel", "Swipe row: back (read aloud)", "Previous"),
  text("nextLabel", "Swipe row: on (read aloud)", "Next"),
]);

const collectionPage = section("collection_page", "Shop page", "Heading and sorting of the shop and category pages", [
  text("homeLabel", "Breadcrumb: home", "Home"),
  text("breadcrumbLabel", "Breadcrumb (read aloud)", "Breadcrumb"),
  shown(text("title", "Heading of the whole catalogue", "ALL PRODUCTS")),
  shown(text("crumbLabel", "Breadcrumb: whole catalogue", "All products")),
  shown(area("lead", "Line under the heading (whole catalogue)", "Explore every wig and extension in the {brand} collection.")),
  flag("showTabs", "Show the category tabs"),
  text("allLabel", "First category tab", "All"),
  text("tabsLabel", "Category tabs (read aloud)", "Categories"),
  text("countOne", "One product ({count})", "{count} product"),
  text("countMany", "Several products ({count})", "{count} products"),
  text("sortLabel", "Sort control (read aloud)", "Sort by"),
  text("sortFeaturedLabel", "Sort: your own order", "Featured"),
  text("sortNewestLabel", "Sort: newest", "Newest"),
  text("sortLowLabel", "Sort: cheapest first", "Price: low to high"),
  text("sortHighLabel", "Sort: dearest first", "Price: high to low"),
  text("emptyText", "Nothing to show", "New pieces are coming soon."),
  text("emptyButton", "Button when there is nothing to show", "Shop all"),
]);

const wishlistWords = section("wishlist_words", "Wishlist page", "Heading and empty state of the saved items page", [
  text("homeLabel", "Breadcrumb: home", "Home"),
  text("crumbLabel", "Breadcrumb: this page", "Wishlist"),
  text("breadcrumbLabel", "Breadcrumb (read aloud)", "Breadcrumb"),
  text("title", "Heading", "YOUR WISHLIST"),
  shown(area("lead", "Line under the heading", "Save your favourite wigs and extensions while you compare lengths and textures.")),
  text("emptyTitle", "Nothing saved yet: heading", "NO SAVED ITEMS YET"),
  area("emptyText", "Nothing saved yet: words", "Tap the heart icon on any product to keep it here for later."),
  text("emptyButton", "Button on the empty page", "Browse the shop"),
  text("removeLabel", "Remove link", "Remove"),
  text("addLabel", "Add button", "Add to cart"),
  text("chooseLabel", "Button when there are options", "Choose options"),
  text("soldOutLabel", "Sold out word", "Sold out"),
]);

const linkColumn = (n: 1 | 2, title: string, rows: Array<[string, string]>): ThemeFieldDefinition[] => [
  text(`col${n}Title`, `Column ${n} title`, title),
  repeater(
    `col${n}Links`,
    `Column ${n} links`,
    8,
    [text("label", "Link words", ""), link("link", "Link (a link with no page is hidden on your shop)", "")],
    rows.map(([label, url]) => ({ label, link: url }))
  ),
];

const footer = section(
  "footer",
  "Footer",
  "Two link columns, your logo and words, social icons and the small print",
  [
    ...linkColumn(1, "SITE INFO", [
      ["Terms of use", "/terms-of-service"],
      ["Cookie Policy", "/cookie-policy"],
      ["Privacy Policy", "/privacy-policy"],
      ["Shipping & Returns", "/shipping-and-returns"],
    ]),
    ...linkColumn(2, "QUICK LINKS", [
      ["Home page", "/"],
      ["Shop all", "/collections/all"],
      ["Contact", "/contact"],
      ["FAQs", "/faq"],
      ["About", "/about"],
    ]),
    shown(area("about", "Words under the logo", "We offer a curated selection of wigs, extensions, and hairpieces designed to complement your natural beauty. Explore our collections and find the texture and length that suits your style.")),
    flag("showSocial", "Show the social icons (links come from Dashboard > Settings)"),
    text("smallPrint", "Small print (empty uses the year and store name)", ""),
    text("privacyLabel", "Privacy link words", "Privacy Policy"),
    link("privacyLink", "Privacy page (empty hides it)", "/privacy-policy"),
  ],
  { supportsToggle: true }
);

const kit: ThemeDefinition = {
  ...base,
  starterPages: ["About", "Contact", "FAQ", "Shipping & Returns", "Privacy Policy", "Terms of Service", "Cookie Policy"],
  publishStarterPages: true,
  // "display": the design sets its own type scale.
  typography: "display",
  supportsWishlist: true,
  ownsAnnouncementBar: true,
  cartDrawer: {
    ...base.cartDrawer,
    orderNoteEnabled: false,
    freeDeliveryEnabled: false,
    upsellEnabled: false,
  },
  editableSections: [
    announcement,
    header,
    hero,
    strip(1, "NEW COLLECTION", "heart"),
    tiles,
    bestsellers,
    split,
    values,
    collage,
    strip(2, "MADE TO BE WORN YOUR WAY", "star"),
    statement,
    featured,
    banner,
    journal,
    strip(3, "FIND YOUR PERFECT MATCH", "diamond"),
    newsletter,
    social,
    productPage,
    points,
    goodToKnow,
    addedPanel,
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

export const theme: ThemeDefinition = { ...kit, productPage: { ...productPageDefaults, showQuantity: true, showPriceInButton: false, showLowStockNote: false } as ThemeDefinition["productPage"] };
export const crownAndSatinTheme = theme;
export default theme;
