/**
 * ZUREA: black-and-white fashion storefront with campaign hero, category promo cards,
 * tabbed product grid, editorial product page, full cart page and matching cart drawer.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import type { EditorPageType, ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/zurea";

const base = createShopKitTheme({
  code: "zurea",
  name: "ZUREA",
  description: "Minimal black-and-white fashion storefront with campaign hero, category promos, tabbed product grid and editorial product & cart pages.",
  cartWord: "cart",
  popularSearches: ["Skirts", "Shoes", "Bags", "Tees"],
  tokens: {
    background: "#FFFFFF",
    surface: "#F4F4F4",
    text: "#111111",
    muted: "#555555",
    accent: "#111111",
    accentText: "#FFFFFF",
    border: "#E6E6E6",
    headingFont: "Barlow Condensed",
    bodyFont: "Inter",
    labelFont: "Inter",
    radius: 0,
    buttonStyle: "solid",
  },
  content: {
    announcement: "The new season edit",
    logoText: "ZUREA",
    heroPanels: [],
    slider: { eyebrow: "", heading: "WE LOVE TREND", linkLabel: "Show all" },
    collections: { eyebrow: "", heading: "SHOP", tiles: [] },
    menuPanels: [],
    sizeGuide: {
      columns: "Size, Fit note",
      rows: [
        { size: "XS", values: "Extra Small" },
        { size: "S", values: "Small" },
        { size: "M", values: "Medium" },
        { size: "L", values: "Large" },
        { size: "XL", values: "Extra Large" },
      ],
      fitHeading: "Sizing",
      fitNotes: "Select a size above before adding to your cart.",
    },
    specs: { heading: "Details", rows: [] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const area = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "textarea", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });
const image = (key: string, label: string, defaultValue = ""): ThemeFieldDefinition => ({ key, label, type: "image", defaultValue });
const bool = (key: string, label: string, defaultValue: boolean): ThemeFieldDefinition => ({ key, label, type: "boolean", defaultValue });
const color = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "color", defaultValue });
const num = (key: string, label: string, defaultValue: number, min = 1, max = 24): ThemeFieldDefinition => ({ key, label, type: "number", defaultValue, min, max });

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

const home = { supportsToggle: true, reorderable: true, pages: ["home"] as EditorPageType[] };

const announcement = section(
  "announcement_bar",
  "Announcement bar",
  "Thin bar at the top of every page (one bar only).",
  [
    text("text", "Left text", "The new season edit"),
    text("linkLabel", "Optional link text", ""),
    link("linkUrl", "Optional link", ""),
    bool("showRightLabel", "Show right text", false),
    text("rightLabel", "Right text", ""),
    link("rightUrl", "Right text link", ""),
    color("bgColor", "Background colour", "#111111"),
    color("textColor", "Text colour", "#FFFFFF"),
  ],
  { supportsToggle: true }
);

const header = section(
  "header",
  "Header",
  "Logo or store name, menu links, search, wishlist and cart button. Custom menus are managed in Dashboard > Menus.",
  [
    text("logoText", "Store name (used when no logo image is set)", "ZUREA"),
    image("logoUrl", "Logo image (optional)", ""),
    bool("showSearch", "Show search button", true),
    bool("showWishlist", "Show wishlist heart", true),
    bool("showAccount", "Show account button (when available)", false),
    text("cartLabel", "Cart button text", "Cart"),
    text("searchLabel", "Search button label (read aloud)", "Search"),
    text("wishlistLabel", "Wishlist button label (read aloud)", "Wishlist"),
    text("menuLabel", "Phone menu label (read aloud)", "Open menu"),
    text("closeMenuLabel", "Close phone menu label (read aloud)", "Close menu"),
    color("cartBg", "Cart button background", "#111111"),
    color("cartText", "Cart button text colour", "#FFFFFF"),
    {
      key: "defaultMenu",
      label: "Default menu items (used until you create a menu in Dashboard > Menus)",
      type: "repeater",
      maxItems: 8,
      itemFields: [
        text("label", "Link name", "Home"),
        link("link", "Link (used when there are no sub-links)", "/"),
        area("subLinks", "Sub-links (optional, one per line: Label | /path)", ""),
      ],
      defaultValue: [
        { label: "Home", link: "/", subLinks: "" },
        { label: "Fashion Store", link: "/collections/all-clothing", subLinks: "All Clothing | /collections/all-clothing\nSkirts & Dresses | /collections/skirts-dresses" },
        { label: "Shoes", link: "/collections/shoes", subLinks: "All Shoes | /collections/shoes" },
        { label: "Watch", link: "/collections/watch", subLinks: "" },
        { label: "More", link: "/collections/all", subLinks: "Bags | /collections/bags\nAccessories | /collections/accessories" },
      ],
    },
  ]
);

const zureaHero = section(
  "zurea_hero",
  "Hero carousel",
  "Campaign hero slides with desktop and phone photos, heading, subtitle and button. No autoplay.",
  [
    {
      key: "slides",
      label: "Slides",
      type: "repeater",
      maxItems: 6,
      itemFields: [
        {
          key: "layout",
          label: "Slide layout",
          type: "select",
          defaultValue: "campaign",
          options: [
            { label: "Full campaign photo", value: "campaign" },
            { label: "Split cut-out photo", value: "promo" },
          ],
        },
        image("desktopImage", "Desktop photo", ""),
        image("mobileImage", "Phone photo (optional)", ""),
        text("title", "Heading", "TRENDY SKIRTS"),
        text("subtitle", "Small text", "CLEAN LINES FOR EVERY DAY"),
        text("buttonLabel", "Button text", "SHOP NOW"),
        text("alt", "Photo description (alt text)", ""),
        link("buttonLink", "Button link", "/collections/skirts-dresses"),
      ],
      defaultValue: [
        {
          layout: "campaign",
          desktopImage: `${IMG}/hero/campaign.webp`,
          mobileImage: `${IMG}/hero/campaign-mobile.webp`,
          alt: "Woman wearing a black belted mini dress against a light wall",
          title: "TRENDY SKIRTS",
          subtitle: "CLEAN LINES FOR EVERY DAY",
          buttonLabel: "SHOP NOW",
          buttonLink: "/collections/skirts-dresses",
        },
        {
          layout: "promo",
          desktopImage: `${IMG}/categories/bags.webp`,
          mobileImage: `${IMG}/categories/bags.webp`,
          alt: "Cream structured handbag",
          title: "DESIGNER BAGS",
          subtitle: "EVERYDAY CARRY",
          buttonLabel: "BUY NOW",
          buttonLink: "/collections/bags",
        },
        {
          layout: "promo",
          desktopImage: `${IMG}/categories/watches.webp`,
          mobileImage: `${IMG}/categories/watches.webp`,
          alt: "Minimal black watch",
          title: "BRANDED WATCH",
          subtitle: "MINIMAL TIMEPIECES",
          buttonLabel: "SHOP NOW",
          buttonLink: "/collections/watch",
        },
        {
          layout: "promo",
          desktopImage: `${IMG}/categories/shoes.webp`,
          mobileImage: `${IMG}/categories/shoes.webp`,
          alt: "White casual sneaker",
          title: "CASUAL SHOES",
          subtitle: "LOW-PROFILE ESSENTIALS",
          buttonLabel: "SHOP NOW",
          buttonLink: "/collections/shoes",
        },
      ],
    },
    text("prevLabel", "Previous slide label (read aloud)", "Previous slide"),
    text("nextLabel", "Next slide label (read aloud)", "Next slide"),
  ],
  home
);

const zureaPromos = section(
  "zurea_promos",
  "Category promos",
  "Three highlight cards with cut-out photo, heading and button.",
  [
    {
      key: "cards",
      label: "Promo cards",
      type: "repeater",
      maxItems: 6,
      itemFields: [
        image("image", "Cut-out image", ""),
        text("title", "Heading", "DESIGNER BAGS"),
        text("buttonLabel", "Button text", "BUY NOW"),
        text("alt", "Image description (alt text)", ""),
        link("buttonLink", "Button link", "/collections/bags"),
        { key: "category", label: "Or pick a category", type: "category_pick", defaultValue: "" },
        color("bgColor", "Card background (optional)", ""),
      ],
      defaultValue: [
        {
          image: `${IMG}/categories/bags.webp`,
          alt: "Cream structured handbag",
          title: "DESIGNER BAGS",
          buttonLabel: "BUY NOW",
          buttonLink: "/collections/bags",
          category: "",
          bgColor: "",
        },
        {
          image: `${IMG}/categories/watches.webp`,
          alt: "Minimal black watch",
          title: "BRANDED WATCH",
          buttonLabel: "SHOP NOW",
          buttonLink: "/collections/watch",
          category: "",
          bgColor: "",
        },
        {
          image: `${IMG}/categories/shoes.webp`,
          alt: "White casual sneaker",
          title: "CASUAL SHOES",
          buttonLabel: "SHOP NOW",
          buttonLink: "/collections/shoes",
          category: "",
          bgColor: "",
        },
      ],
    },
  ],
  home
);

const zureaFeatured = section(
  "zurea_featured_products",
  "Featured products",
  "Centered heading, 3 switchable tabs, paging arrows and 4-column product grid.",
  [
    text("heading", "Heading", "WE LOVE TREND"),
    bool("showIcon", "Show bag icon under heading", true),
    num("perPage", "Products per page", 8, 2, 24),
    text("tab1Label", "Tab 1 name", "Featured Products"),
    { key: "tab1Category", label: "Tab 1 category (empty shows all)", type: "category_pick", defaultValue: "" },
    { key: "tab1Products", label: "Tab 1 hand-picked products", type: "product_multi", defaultValue: [] },
    text("tab2Label", "Tab 2 name", "New Products"),
    { key: "tab2Category", label: "Tab 2 category (empty shows latest first)", type: "category_pick", defaultValue: "" },
    { key: "tab2Products", label: "Tab 2 hand-picked products", type: "product_multi", defaultValue: [] },
    text("tab3Label", "Tab 3 name", "Curated Edit"),
    { key: "tab3Category", label: "Tab 3 category (empty shows full catalogue)", type: "category_pick", defaultValue: "" },
    { key: "tab3Products", label: "Tab 3 hand-picked products", type: "product_multi", defaultValue: [] },
    text("addToCartLabel", "Add to cart button", "Add To Cart"),
    text("outOfStockLabel", "Out of stock button", "Out Of Stock"),
    text("selectOptionLabel", "Choose options label", "Select Options"),
    text("emptyText", "Empty category message", "No products found in this category."),
    text("showAllLabel", "Clear filter button", "Show all products"),
    text("prevLabel", "Previous page label (read aloud)", "Previous products"),
    text("nextLabel", "Next page label (read aloud)", "Next products"),
  ],
  home
);

const productPage = section(
  "product_page",
  "Product page & details",
  "Labels and 3 accordions (Description, Sizing, Delivery & Returns) on the product page.",
  [
    text("homeLabel", "Breadcrumb: Home", "Home"),
    text("shopLabel", "Breadcrumb: Shop", "Shop"),
    text("colorLabel", "Colour label", "COLOR"),
    text("sizeLabel", "Size label", "SIZE"),
    text("quantityLabel", "Quantity label", "QUANTITY"),
    text("addToCartLabel", "Add to cart button", "ADD TO CART"),
    text("addingLabel", "While adding", "ADDING..."),
    text("outOfStockLabel", "Out of stock button", "OUT OF STOCK"),
    text("unavailableLabel", "Unavailable combination", "UNAVAILABLE"),
    text("saveWishlistLabel", "Save to wishlist button", "SAVE TO WISHLIST"),
    text("savedWishlistLabel", "Saved to wishlist button", "SAVED TO WISHLIST"),
    bool("showAccordion1", "Show accordion 1", true),
    text("accordion1Title", "Accordion 1 title", "Description"),
    area("accordion1Fallback", "Accordion 1 text (used when a product has no description)", "Select an available colour and size above before adding to your cart."),
    bool("showAccordion2", "Show accordion 2", true),
    text("accordion2Title", "Accordion 2 title", "Sizing"),
    area("accordion2Text", "Accordion 2 text", "When a product comes in different sizes, choose yours above before adding to your cart."),
    bool("showAccordion3", "Show accordion 3", true),
    text("accordion3Title", "Accordion 3 title", "Delivery & Returns"),
    area("accordion3Text", "Accordion 3 text", "Delivery options and prices are shown at checkout. Contact the store owner with any delivery or returns questions."),
  ],
  { pages: ["product"] as EditorPageType[] }
);

const relatedProducts = section(
  "related_products",
  "Related products",
  "YOU MAY ALSO LIKE row shown under each product.",
  [
    text("heading", "Heading", "YOU MAY ALSO LIKE"),
    num("limit", "Products shown", 4, 2, 12),
    { key: "products", label: "Hand-picked products (empty shows related)", type: "product_multi", defaultValue: [] },
  ],
  { supportsToggle: true, pages: ["product"] as EditorPageType[] }
);

const cartWords = section(
  "cart_words",
  "Cart page & order summary",
  "Words and toggles for the full cart page, order summary box, and slide-out cart panel.",
  [
    text("heading", "Cart page heading", "SHOPPING CART"),
    text("title", "Cart panel heading", "SHOPPING CART"),
    text("emptyTitle", "Empty cart message", "Your cart is empty."),
    text("emptyTotalLabel", "Empty cart total label", "Total"),
    text("emptyButton", "Empty cart button", "CONTINUE SHOPPING"),
    link("emptyLink", "Empty cart button link", "/collections/all"),
    text("summaryTitle", "Order summary heading", "ORDER SUMMARY"),
    text("subtotalLabel", "Subtotal label", "Subtotal"),
    text("shippingLabel", "Shipping label", "Shipping"),
    text("shippingNote", "Shipping note", "Calculated at checkout"),
    bool("showPromo", "Show promo code box", true),
    text("promoPlaceholder", "Promo code placeholder", "Promo code"),
    text("applyLabel", "Apply button", "APPLY"),
    text("totalLabel", "Total label", "Total"),
    text("checkoutLabel", "Checkout button", "PROCEED TO CHECKOUT"),
    text("payingLabel", "While opening Stripe", "Opening checkout..."),
    text("secureLabel", "Security note", "Secure checkout by Stripe"),
    text("removeLabel", "Remove button label (read aloud)", "Remove item"),
    text("deliveryLabel", "Delivery options heading", "Delivery options"),
    text("chooseDeliveryButton", "Button when delivery needs picking", "Choose delivery"),
    text("chooseDeliveryText", "Helper text when delivery needs picking", "Pick a delivery option to see your total."),
    text("discountLabel", "Discount label", "Discount code"),
    text("discountPlaceholder", "Discount input hint", "Promo code"),
    text("totalBeforeDeliveryLabel", "Total before delivery label", "Total before delivery"),
  ],
  { pages: ["cart"] as EditorPageType[] }
);

const completeTheLook = section(
  "complete_the_look",
  "Complete the look",
  "Product row under the cart. Hidden when the cart is empty.",
  [
    text("heading", "Heading", "COMPLETE THE LOOK"),
    num("limit", "Products shown", 4, 2, 12),
    { key: "products", label: "Hand-picked products (empty shows suggestions)", type: "product_multi", defaultValue: [] },
  ],
  { supportsToggle: true, pages: ["cart"] as EditorPageType[] }
);

const collectionPage = section(
  "collection_page",
  "Shop & collection page",
  "Words for the /collections pages.",
  [
    text("homeLabel", "Breadcrumb: Home", "Home"),
    text("allTitle", "All products heading", "ALL PRODUCTS"),
    text("emptyTitle", "Empty collection heading", "No products here yet"),
    text("emptyText", "Empty collection message", "Try another category or view all products."),
    text("emptyButton", "Empty collection button", "Show all products"),
    text("sortLabel", "Sort label", "Sort"),
    text("countOne", "Count (1 product)", "{count} product"),
    text("countMany", "Count (many products)", "{count} products"),
  ],
  { pages: ["shop"] as EditorPageType[] }
);

const wishlistPage = section(
  "wishlist_page",
  "Wishlist page",
  "Words for the /wishlist page.",
  [
    text("title", "Heading", "YOUR WISHLIST"),
    text("countOne", "Count (1 saved item)", "{count} saved item"),
    text("countMany", "Count (many saved items)", "{count} saved items"),
    text("emptyTitle", "Empty message", "Nothing saved yet."),
    text("emptyText", "Empty helper text", "Save items you like to find them here later."),
    text("emptyButton", "Empty button", "Shop all"),
    link("emptyLink", "Empty button link", "/collections/all"),
  ]
);

const searchOverlay = section(
  "search_overlay",
  "Search panel",
  "Words for the header search dropdown and search results.",
  [
    text("title", "Search label", "Search"),
    text("placeholder", "Search input hint", "Search products"),
    text("closeLabel", "Close search label (read aloud)", "Close search"),
    text("popularHeading", "Quick links heading", "Popular searches"),
    text("popular", "Quick links (comma separated)", "Skirts, Shoes, Bags, Tees"),
    text("categoriesHeading", "Categories heading", "Shop by category"),
    text("resultOne", "Result count (1)", "{count} result"),
    text("resultMany", "Result count (many)", "{count} results"),
    text("emptyText", "No results message", "No products match \"{query}\"."),
    text("viewAllLabel", "View all results link", "View all results"),
  ]
);

const footer = section(
  "footer",
  "Footer",
  "Brand mark, two link columns, newsletter sign-up, copyright and social links.",
  [
    text("brandName", "Brand name (used when no logo image is set)", "ZUREA"),
    image("logoUrl", "Logo image (optional)", ""),
    text("col1Heading", "Column 1 heading", "SHOP"),
    {
      key: "col1Links",
      label: "Column 1 links",
      type: "repeater",
      maxItems: 8,
      itemFields: [text("label", "Link name", "All Clothing"), link("link", "Link", "/collections/all-clothing")],
      defaultValue: [
        { label: "All Clothing", link: "/collections/all-clothing" },
        { label: "Shoes", link: "/collections/shoes" },
        { label: "Accessories", link: "/collections/accessories" },
      ],
    },
    text("col2Heading", "Column 2 heading", "HELP"),
    {
      key: "col2Links",
      label: "Column 2 links",
      type: "repeater",
      maxItems: 8,
      itemFields: [text("label", "Link name", "Contact"), link("link", "Link", "/contact")],
      defaultValue: [
        { label: "Contact", link: "/contact" },
        { label: "Delivery & Returns", link: "/delivery-returns" },
        { label: "Sizing", link: "/sizing" },
      ],
    },
    bool("showNewsletter", "Show newsletter form", true),
    text("newsletterHeading", "Newsletter heading", "NEWSLETTER"),
    text("newsletterText", "Newsletter text", "Sign up for collection updates."),
    text("newsletterPlaceholder", "Email placeholder", "Email address"),
    text("newsletterButton", "Sign up button", "SIGN UP"),
    text("consentText", "Privacy / consent note", "You can unsubscribe at any time."),
    text("copyrightText", "Copyright text (empty uses store name)", ""),
    bool("showSocials", "Show social icons (from Store Settings)", true),
  ],
  { supportsToggle: true }
);

const zureaColours = section(
  "zurea_colours",
  "Theme colours",
  "Global palette for ZUREA. Individual sections can also override their own background and text colours.",
  [
    color("bg", "Page background", "#FFFFFF"),
    color("ink", "Primary text & accents", "#111111"),
    color("inkDeep", "Hover dark", "#000000"),
    color("surface", "Light surface", "#F4F4F4"),
    color("promoBg", "Promo & footer background", "#F2F2F2"),
    color("summaryBg", "Order summary background", "#F8F8F8"),
    color("body", "Secondary text", "#555555"),
    color("muted", "Muted text (4.5:1+ on white)", "#6F6F6F"),
    color("border", "Hairline border", "#E6E6E6"),
    color("borderStrong", "Strong border", "#C8C8C8"),
  ]
);

/** The product page words, so a new store shows the same words before and after its first save. */
const productPageDefaults = Object.fromEntries(productPage.fields.map((f) => [f.key, f.defaultValue]));

export const zureaTheme: ThemeDefinition = {
  productPage: productPageDefaults as ThemeDefinition["productPage"],
  ...base,
  supportsWishlist: true,
  ownsAnnouncementBar: true,
  editableSections: [
    announcement,
    header,
    zureaHero,
    zureaPromos,
    zureaFeatured,
    productPage,
    relatedProducts,
    cartWords,
    completeTheLook,
    collectionPage,
    wishlistPage,
    searchOverlay,
    footer,
    zureaColours,
  ]
};

export default zureaTheme;
