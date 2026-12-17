/**
 * Stillblock: the catalogue-first streetwear theme with a Light and a Dark mode.
 * The home page is the product grid. Built on the shop kit's schema.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const base = createShopKitTheme({
  code: "stillblock",
  name: "Stillblock",
  description: "A catalogue-first streetwear shop with Light and Dark modes.",
  cartWord: "cart",
  popularSearches: ["Hoodies", "Bombers", "Tees"],
  tokens: {
    background: "#EDEDEA",
    surface: "#E2E2DE",
    text: "#101110",
    muted: "#454943",
    accent: "#101110",
    accentText: "#FFFFFF",
    border: "#CACCC4",
    headingFont: "Archivo Black",
    bodyFont: "Work Sans",
    labelFont: "Work Sans",
    radius: 0,
    buttonStyle: "solid",
  },
  darkTokens: {
    background: "#171818",
    surface: "#292B2B",
    text: "#F7F7F6",
    muted: "#BDBFBD",
    accent: "#F7F7F6",
    accentText: "#101110",
    border: "#4A4D4C",
  },
  content: {
    announcement: "New pieces just landed",
    logoText: "STILLBLOCK",
    heroPanels: [],
    slider: { eyebrow: "", heading: "", linkLabel: "" },
    collections: { eyebrow: "", heading: "", tiles: [] },
    menuPanels: [],
    sizeGuide: {
      columns: "Size, Chest (cm), Length (cm)",
      rows: [
        { size: "XS", values: "104, 64" },
        { size: "S", values: "110, 66" },
        { size: "M", values: "116, 68" },
        { size: "L", values: "122, 70" },
        { size: "XL", values: "128, 72" },
      ],
      fitHeading: "Fit notes",
      fitNotes: "A relaxed everyday fit. Compare the measurements with a piece you already own.",
    },
    specs: { heading: "Fabric and care", rows: [] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });
const flag = (key: string, label: string, defaultValue: boolean): ThemeFieldDefinition => ({ key, label, type: "boolean", defaultValue });

const byType = (type: string) => base.editableSections.find((s) => s.type === type) as ThemeSectionDefinition;
const fieldsOf = (type: string, keys: string[]) => byType(type).fields.filter((f) => keys.includes(f.key));
const withoutFields = (type: string, keys: string[]) => byType(type).fields.filter((f) => !keys.includes(f.key));

const announcement: ThemeSectionDefinition = { ...byType("announcement_bar"), defaultEnabled: false };

const header: ThemeSectionDefinition = {
  ...byType("header"),
  description: "Logo, menu, search, wishlist, account and cart. Menu links are in Dashboard > Menus.",
  fields: [
    ...fieldsOf("header", ["logoText"]),
    flag("showLogoMark", "Small square after the logo", true),
    ...fieldsOf("header", ["sticky", "menuLabel", "closeLabel", "searchLabel", "bagLabel"]),
    flag("showWishlist", "Show wishlist", true),
    text("accountLabel", "Account link word", "My account"),
    link("accountLink", "Account link (empty hides the icon)", ""),
  ],
};

const catalog: ThemeSectionDefinition = {
  id: "catalog_grid",
  type: "catalog_grid",
  label: "Catalogue grid",
  description: "The product grid on the home page and on collection pages, with filters",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    text("homeLabel", "Home word in the path line", "Home"),
    text("catalogLabel", "Catalogue word in the path line", "Catalog"),
    {
      key: "columns",
      label: "Products per row on a computer",
      type: "select",
      defaultValue: "4",
      options: [
        { label: "3", value: "3" },
        { label: "4", value: "4" },
      ],
    },
    { key: "perPage", label: "Products per page", type: "number", defaultValue: 16 },
    flag("showFilters", "Show the filters button", true),
    text("filtersLabel", "Filters button", "Filters"),
    text("categoryLabel", "Category heading", "Category"),
    text("sizeLabel", "Size heading", "Size"),
    text("priceLabel", "Price heading", "Price"),
    text("minLabel", "Lowest price word", "Min"),
    text("maxLabel", "Highest price word", "Max"),
    text("clearLabel", "Clear filters link", "Clear filters"),
    text("showOneLabel", "Filter button for one product ({count} is the number)", "Show {count} product"),
    text("showManyLabel", "Filter button for several ({count} is the number)", "Show {count} products"),
    text("closeLabel", "Close word", "Close"),
    text("pagerLabel", "Page numbers label (for screen readers)", "Pages"),
    text("previousLabel", "Previous page (for screen readers)", "Previous page"),
    text("nextLabel", "Next page (for screen readers)", "Next page"),
    text("soldOutLabel", "Sold out word", "Sold out"),
    text("emptyHeading", "Heading when nothing matches", "No products match"),
    text("emptyText", "Text when nothing matches", "Try removing a filter."),
  ],
};

const newsletterBase = byType("newsletter");
const newsletter: ThemeSectionDefinition = {
  ...newsletterBase,
  label: "Footer news sign-up",
  description: "The heading and email box at the top of the footer",
  reorderable: false,
  fields: newsletterBase.fields
    .filter((f) => f.key !== "backgroundColor" && f.key !== "textColor")
    .map((f) => {
      if (f.key === "heading") return { ...f, defaultValue: "STILLBLOCK NEWS", isDemo: true, isSample: true, liveValue: "News" };
      if (f.key === "subheading") return { ...f, defaultValue: "New releases and restocks by email.", isDemo: true, isSample: true, liveValue: "" };
      if (f.key === "buttonLabel") return { ...f, defaultValue: "Sign up" };
      if (f.key === "placeholder") return { ...f, defaultValue: "Email address" };
      return f;
    }),
};

const buyWords = [
  "homeLabel",
  "addToCartLabel",
  "sizeGuideLabel",
  "closeLabel",
  "soldOutLabel",
  "unavailableLabel",
  "buyNowLabel",
  "addingLabel",
  "quantityLabel",
  "skuLabel",
  "lowStockText",
  "lowStockOptionText",
  "categoriesLabel",
  "newBadgeLabel",
  "imageAlt",
  "relatedHeading",
  "relatedLinkLabel",
  "deliveryLines",
];
const productPage: ThemeSectionDefinition = {
  ...byType("product_page"),
  fields: [
    ...fieldsOf("product_page", buyWords).map((f) => {
      if (f.key === "relatedLinkLabel") return { ...f, defaultValue: "" };
      // Sample only: a live store shows nothing here until the owner writes it.
      if (f.key === "deliveryLines") return { ...f, isDemo: true, isSample: true, defaultValue: [{ text: "Sample line: add your delivery times and returns policy here." }] };
      return f;
    }),
    text("catalogLabel", "Catalogue word in the path line", "Catalog"),
    text("outOfStockText", "Out of stock line ({size} is the choice)", "Size {size} is out of stock."),
    text("outOfStockLabel", "Out of stock button", "Out of stock"),
    text("chooseOptionLabel", "Button before a choice is made ({option} is its name)", "Select a {option}"),
    text("detailsHeading", "Details heading", "Details and care"),
    text("deliveryHeading", "Delivery heading", "Delivery and returns"),
    text("reviewsHeading", "Reviews heading", "Reviews"),
    flag("showBuyNow", "Show a Buy it now button", false),
  ],
};

const footerBase = byType("footer");
const footerLink = (label: string, href: string) => ({ label, link: href });
const footer: ThemeSectionDefinition = {
  ...footerBase,
  description: "Links, social icons, copyright and the large name at the bottom",
  fields: [
    ...fieldsOf("footer", ["brandName"]).map((f) => ({ ...f, defaultValue: "" })),
    ...fieldsOf("footer", ["copyrightText"]).map((f) => ({ ...f, defaultValue: "" })),
    {
      key: "links",
      label: "Footer links",
      type: "repeater",
      maxItems: 8,
      itemFields: [text("label", "Words", ""), link("link", "Link", "")],
      defaultValue: [
        footerLink("Home", "/"),
        footerLink("Catalog", "/collections/all"),
        footerLink("About", "/about"),
        footerLink("Privacy Policy", "/privacy-policy"),
      ],
      // Sample rows: a live website drops untouched ones and shows the footer menu pages instead.
      isDemo: true,
      isSample: true,
      hint: "These are sample links. Until you change them, your live website shows your footer menu pages. A link to a page you have not published stays hidden.",
    },
    flag("showWordmark", "Large name across the bottom", true),
  ],
};

/** The product page's own defaults, so its wording is the same before and after the settings are read. */
const productPageDefaults = Object.fromEntries(productPage.fields.map((f) => [f.key, f.defaultValue]));

export const stillblockTheme: ThemeDefinition = {
  ...base,
  typography: "display",
  supportsWishlist: true,
  productPage: productPageDefaults as ThemeDefinition["productPage"],
  editableSections: [
    announcement,
    header,
    catalog,
    newsletter,
    productPage,
    byType("size_guide"),
    byType("product_specs"),
    byType("cart_words"),
    byType("search_overlay"),
    footer,
  ],
};

export default stillblockTheme;
