/**
 * Fresh and Fit: a free, catalogue-first clothing theme with a centred logo and menu.
 * The home page is the product grid. Built on the shop kit's schema.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const base = createShopKitTheme({
  code: "fresh-and-fit",
  name: "Fresh and Fit",
  description: "A clean, free clothing shop: centred logo, category menu and a product grid. Tags: free, fashion, activewear, minimal.",
  cartWord: "cart",
  popularSearches: [],
  tokens: {
    background: "#FFFFFF",
    surface: "#F5F5F5",
    text: "#111111",
    muted: "#555555",
    accent: "#111111",
    accentText: "#FFFFFF",
    border: "#EAEAEA",
    headingFont: "Work Sans",
    bodyFont: "Work Sans",
    labelFont: "Work Sans",
    radius: 0,
    buttonStyle: "solid",
  },
  content: {
    announcement: "",
    logoText: "FRESH AND FIT",
    heroPanels: [],
    slider: { eyebrow: "", heading: "", linkLabel: "" },
    collections: { eyebrow: "", heading: "", tiles: [] },
    menuPanels: [],
    sizeGuide: {
      columns: "",
      rows: [],
      fitHeading: "",
      fitNotes: "Lay a top that fits you flat and measure across the chest from armpit to armpit. Contact us for garment measurements.",
    },
    specs: { heading: "Fabric and care", rows: [] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });
const flag = (key: string, label: string, defaultValue: boolean): ThemeFieldDefinition => ({ key, label, type: "boolean", defaultValue });
const num = (key: string, label: string, defaultValue: number): ThemeFieldDefinition => ({ key, label, type: "number", defaultValue });
const pick = (key: string, label: string, defaultValue: string, options: [string, string][]): ThemeFieldDefinition => ({
  key,
  label,
  type: "select",
  defaultValue,
  options: options.map(([value, name]) => ({ value, label: name })),
});

const byType = (type: string) => base.editableSections.find((s) => s.type === type) as ThemeSectionDefinition;
const fieldsOf = (type: string, keys: string[]) => byType(type).fields.filter((f) => keys.includes(f.key));
const reword = (type: string, words: Record<string, string>): ThemeSectionDefinition => ({
  ...byType(type),
  fields: byType(type).fields.map((f) => (f.key in words ? { ...f, defaultValue: words[f.key] } : f)),
});

const announcement: ThemeSectionDefinition = { ...byType("announcement_bar"), defaultEnabled: false };

const header: ThemeSectionDefinition = {
  ...byType("header"),
  supportsToggle: false,
  description: "Logo, category menu, heart, search, account and cart. Menu links are in Dashboard > Menus.",
  fields: [
    ...fieldsOf("header", ["logoText"]),
    { key: "logoImage", label: "Logo picture (empty uses your store logo)", type: "image", defaultValue: "" },
    num("logoWidth", "Logo width on a computer (pixels)", 300),
    num("logoWidthMobile", "Logo width on a phone (pixels)", 220),
    text("homeLabel", "Home word (read after the logo name)", "home"),
    flag("sticky", "Keep the header in view when scrolling", false),
    text("navLabel", "Menu name (for screen readers)", "Shop categories"),
    text("allLabel", "First menu link word", "All"),
    text("bagLabel", "Cart word", "Cart"),
    flag("showCartIcon", "Cart picture beside the word", true),
    flag("showSearch", "Show the search icon", false),
    text("searchLabel", "Search word", "Search"),
    flag("showWishlist", "Wishlist (lets shoppers save products)", true),
    flag("showHearts", "Always show the heart in the header and on product cards", false),
    ...fieldsOf("header", ["showAccount", "accountLabel", "accountLink"]).map((f) =>
      f.key === "showAccount" ? { ...f, defaultValue: false } : f
    ),
  ],
};

const catalog: ThemeSectionDefinition = {
  id: "catalog_grid",
  type: "catalog_grid",
  label: "Product grid",
  description: "The products on the home page and collection pages, and the saved list",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    text("heading", "Page heading (for screen readers)", "All products"),
    pick("columns", "Products per row on a computer", "5", [["3", "3"], ["4", "4"], ["5", "5"]]),
    num("perPage", "Products shown before Show more", 25),
    pick("sort", "Order", "newest", [
      ["newest", "Newest first"],
      ["price-asc", "Price, low to high"],
      ["price-desc", "Price, high to low"],
      ["name", "Name, A to Z"],
    ]),
    { key: "showMoreLabel", label: "Show more button", type: "text", buttonColour: true, defaultValue: "Show more" },
    text("loadingLabel", "While more products load", "Loading..."),
    text("loadFailedText", "If more products cannot load", "Could not load more products. Try again."),
    text("soldOutLabel", "Sold out word", "Sold out"),
    text("wasLabel", "Word before the old price (for screen readers)", "Was"),
    text("nowLabel", "Word before the new price (for screen readers)", "Now"),
    text("emptyText", "Text when there are no products", "No products here yet."),
    flag("showFilters", "Show filters", false),
    text("filtersLabel", "Filters button", "Filters"),
    text("sizeLabel", "Size filter heading", "Size"),
    text("priceLabel", "Price filter heading", "Price"),
    text("minLabel", "Lowest price word", "Min"),
    text("maxLabel", "Highest price word", "Max"),
    text("clearLabel", "Clear filters link", "Clear filters"),
    text("noMatchText", "Text when no product matches the filters", "No products match. Try removing a filter."),
    text("wishlistHeading", "Saved list heading", "Wishlist"),
    text("wishlistEmptyText", "Saved list when empty", "Nothing saved yet."),
    text("shopAllLabel", "Saved list button", "Shop all"),
  ],
};

const buyWords = [
  "addToCartLabel", "sizeGuideLabel", "soldOutLabel", "unavailableLabel", "buyNowLabel",
  "addingLabel", "quantityLabel", "lowStockText", "lowStockOptionText", "imageAlt",
  "relatedHeading", "deliveryLines",
];

const productPage: ThemeSectionDefinition = {
  ...byType("product_page"),
  fields: [
    ...fieldsOf("product_page", buyWords).map((f): ThemeFieldDefinition => {
      if (f.key === "addToCartLabel") return { ...f, buttonColour: true };
      if (f.key === "sizeGuideLabel") return { ...f, label: "Size guide heading" };
      if (f.key === "deliveryLines") {
        return { ...f, isDemo: true, isSample: true, defaultValue: [{ text: "Sample line: add your delivery times and returns policy here." }] };
      }
      return f;
    }),
    text("descriptionHeading", "Description heading", "Description"),
    text("deliveryHeading", "Delivery heading", "Delivery and returns"),
    text("reviewsHeading", "Reviews heading", "Reviews"),
    text("chooseOptionText", "Message when nothing is chosen ({option} is its name)", "Choose a {option}."),
    text("outOfStockText", "Out of stock line ({size} is the choice)", "{size} is out of stock."),
    flag("showBuyNow", "Show a Buy it now button", false),
    flag("showRelated", "Show related products", false),
  ],
};

const sizeGuide: ThemeSectionDefinition = {
  ...byType("size_guide"),
  description: "Words and an optional size table under the Size guide heading on a product",
};

const searchBase = byType("search_overlay");
const search: ThemeSectionDefinition = {
  ...searchBase,
  fields: [
    ...searchBase.fields.filter((f) => f.key === "title"),
    text("placeholder", "Search box hint", "Search products"),
    text("closeLabel", "Close word", "Close"),
    text("hintText", "Line before typing", "Type a product name."),
    text("noneText", "Line when nothing matches", "No products match your search."),
  ],
};

const cartBase = reword("cart_words", { title: "Cart", emptyTitle: "Your cart is empty.", emptyText: "", discountPlaceholder: "Enter code" });
const cartWords: ThemeSectionDefinition = {
  ...cartBase,
  fields: [...cartBase.fields, text("deliveryHeading", "Delivery choices heading", "Delivery options"), text("notePlaceholder", "Words inside the order note box", "Add a note to your order")],
};

const footerBase = byType("footer");
const footer: ThemeSectionDefinition = {
  ...footerBase,
  supportsToggle: false,
  description: "Social links, page links, copyright and payment cards",
  fields: [
    ...fieldsOf("footer", ["brandName", "copyrightText"]).map((f) => ({ ...f, defaultValue: "" })),
    text("navLabel", "Footer links name (for screen readers)", "Footer"),
    {
      key: "links",
      label: "Footer links",
      type: "repeater",
      maxItems: 10,
      itemFields: [text("label", "Words", ""), link("link", "Link", "")],
      defaultValue: [
        { label: "FAQ and contact", link: "/faq" },
        { label: "Terms", link: "/terms" },
        { label: "Refund policy", link: "/refund-policy" },
      ],
      isDemo: true,
      isSample: true,
      hint: "These are sample links. Until you change them, your live website shows your footer menu pages. A link to a page you have not published stays hidden.",
    },
    flag("showPayments", "Show payment cards (only when card payments are connected)", true),
    flag("showVisa", "Visa", true),
    flag("showMastercard", "Mastercard", true),
    flag("showAmex", "American Express", true),
    text("paymentsLabel", "Payment cards name (for screen readers)", "Accepted cards"),
  ],
};

export const theme: ThemeDefinition = {
  ...base,
  // Not the kit's editorial preset: it would undo this theme's capitals and compact cart.
  typography: undefined,
  supportsWishlist: true,
  uiStrings: { ...base.uiStrings, addToWishlist: "Save to wishlist", savedToWishlist: "Saved to wishlist" },
  productPage: {
    ...Object.fromEntries(productPage.fields.map((f) => [f.key, f.defaultValue])),
    // The button colour choice, empty until the owner picks one.
    addToCartLabelColour: "",
    addToCartLabelColourFill: "",
    addToCartLabelColourText: "",
  } as ThemeDefinition["productPage"],
  editableSections: [
    announcement,
    header,
    catalog,
    productPage,
    sizeGuide,
    byType("product_specs"),
    cartWords,
    search,
    footer,
  ],
};

export default theme;
