/**
 * DEWÉ SKIN: a K-beauty skincare store theme (white and blush, Belleza headings, soft corners).
 * Built on the shop kit. This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import { accountFields, createAnnouncementBarSection } from "@/lib/themes/sectionBuilders";
import type { EditorPageType, ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/dewe-skin";

const base = createShopKitTheme({
  code: "dewe-skin",
  name: "DEWÉ SKIN",
  description: "A calm skincare store: full-width photo, a row of bestsellers, routine tips and a soft blush footer.",
  tokens: {
    background: "#ffffff",
    surface: "#f8f0ec",
    text: "#1e1b19",
    muted: "#5e5550",
    accent: "#dec8be",
    accentText: "#1e1b19",
    border: "#d8cec8",
    headingFont: "Belleza",
    bodyFont: "Inter",
    labelFont: "Inter",
    radius: 5,
    buttonStyle: "solid",
  },
  content: {
    announcement: "",
    logoText: "DEWÉ SKIN",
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

const announcement = ((): ThemeSectionDefinition => {
  const s = createAnnouncementBarSection({ defaultText: "SKINCARE FOR EVERY DAY" });
  return {
    ...s,
    fields: [
      shown(text("wideText", "Words before it, on computers and tablets", "NEW ARRIVALS ARE HERE • ")),
      ...s.fields.map((f) => (f.key === "text" ? shown(f) : f)),
    ],
  };
})();

const header = section("header", "Header", "Store name, search, account and the bag. The menu itself is in Dashboard > Menus", [
  sample(text("logoText", "Store name (empty uses your store name)", "DEWÉ SKIN")),
  shown(text("searchPlaceholder", "Search box hint", "Search products")),
  text("searchLabel", "Search (read aloud)", "Search"),
  text("accountAria", "Account (read aloud)", "Account"),
  text("bagLabel", "Bag (read aloud)", "Bag"),
  text("wishlistLabel", "Wishlist word", "Wishlist"),
  text("menuLabel", "Phone menu button (read aloud)", "Open menu"),
  text("closeLabel", "Phone menu close button (read aloud)", "Close menu"),
  text("navShopLabel", "Default menu: Shop (used until you build a menu)", "SHOP"),
  text("navAllLabel", "Default menu: All products", "All Products"),
  text("navBestLabel", "Default menu: Bestsellers", "Bestsellers"),
  text("navRoutineLabel", "Default menu: Routine", "Glass Skin Routine"),
  text("navCollectionsLabel", "Default menu: Collections", "COLLECTIONS"),
  text("navAboutLabel", "Default menu: About", "ABOUT"),
  text("skipLabel", "Skip to content link", "Skip to content"),
  flag("showWishlist", "Show wishlist"),
  ...accountFields(),
]);

const hero = section(
  "dewe_hero",
  "Hero",
  "Big photo with a headline and one button",
  [
    shown(image("image", "Photo (computer)", `${IMG}/hero/desktop.webp`)),
    shown(image("mobileImage", "Photo (phone, optional)", `${IMG}/hero/mobile.webp`)),
    shown(text("imageAlt", "Photo description (for screen readers)", "Woman with glowing skin beside skincare bottles")),
    shown(text("eyebrow", "Small label", "THE K-BEAUTY REVOLUTION")),
    shown(area("heading", "Headline (a new line breaks it)", "YOUR GLOW\nSTARTS HERE")),
    shown(text("sub", "Line under the headline", "Discover the art of effortless glass skin.")),
    shown(text("buttonLabel", "Button words", "SHOP NOW")),
    link("buttonLink", "Button link", "/#bestsellers"),
  ],
  { ...block, ...home }
);

const bestsellers = section(
  "dewe_bestsellers",
  "Bestsellers",
  "A heading and a row of products with add buttons",
  [
    shown(text("title", "Heading", "BESTSELLERS")),
    shown(text("sub", "Line under the heading", "Four steps for a fresh, dewy finish")),
    {
      key: "source",
      label: "Which products",
      type: "select",
      defaultValue: "latest",
      options: [
        { label: "Newest products (automatic)", value: "latest" },
        { label: "One category", value: "category" },
        { label: "Choose products", value: "manual" },
      ],
    },
    { key: "categoryId", label: "Category", type: "category_pick", visibleWhen: { field: "source", equals: "category" } },
    { key: "productIds", label: "Products, in order", type: "product_multi", defaultValue: [], visibleWhen: { field: "source", equals: "manual" } },
    count("limit", "How many products", 4, 1, 8),
    text("anchorId", "Link anchor (letters and dashes)", "bestsellers"),
  ],
  { ...block, ...home }
);

const card = (n: 1 | 2, d: { anchor: string; img: string; alt: string; title: string; body: string; button: string; link: string }) => [
  shown(image(`card${n}Image`, `Card ${n} photo`, `${IMG}/philosophy/${d.img}`)),
  shown(text(`card${n}Alt`, `Card ${n} photo description`, d.alt)),
  shown(text(`card${n}Title`, `Card ${n} heading`, d.title)),
  shown(area(`card${n}Text`, `Card ${n} words`, d.body)),
  shown(text(`card${n}Button`, `Card ${n} button words`, d.button)),
  link(`card${n}Link`, `Card ${n} button link`, d.link),
  text(`card${n}Anchor`, `Card ${n} link anchor`, d.anchor),
];

const philosophy = section(
  "dewe_philosophy",
  "Philosophy",
  "A heading with two photo cards. {brand} becomes your store name",
  [
    shown(text("title", "Heading", "THE {brand} PHILOSOPHY")),
    ...card(1, {
      anchor: "story",
      img: "rice-and-blossoms.webp",
      alt: "Rice, cream and blossoms",
      title: "BEAUTY IN EVERY DETAIL",
      body: "Inspired by Korean skincare rituals, we pair rice and gentle botanicals with textures you’ll look forward to using.",
      button: "OUR STORY",
      link: "/#routine",
    }),
    ...card(2, {
      anchor: "collection",
      img: "glass-skin-collection.webp",
      alt: "Four skincare products on stone",
      title: "THE GLASS SKIN COLLECTION",
      body: "Cleanse, hydrate and brighten with four simple steps for a fresh, dewy finish.",
      button: "EXPLORE ALL PRODUCTS",
      link: "/collections/all",
    }),
  ],
  { ...block, ...home }
);

const routine = section(
  "dewe_routine",
  "Routine",
  "A photo with morning and evening tips. When it is the last block, the footer sits beside the photo",
  [
    shown(image("image", "Photo", `${IMG}/community/travertine-tray.webp`)),
    shown(text("imageAlt", "Photo description (for screen readers)", "Skincare products on a travertine tray")),
    shown(text("title", "Heading", "THE {brand} ROUTINE")),
    shown(text("morningTitle", "First tip heading", "THE MORNING ROUTINE")),
    shown(area("morningText", "First tip words", "Start with the rice cleanser, then layer essence under your water cream.")),
    shown(text("eveningTitle", "Second tip heading", "THE EVENING ROUTINE")),
    shown(area("eveningText", "Second tip words", "After cleansing, press in the glow serum and finish with a layer of water cream.")),
    text("anchorId", "Link anchor (letters and dashes)", "routine"),
  ],
  { ...block, ...home }
);

const productPage = section(
  "product_page",
  "Product page words",
  "Words around the photos, options, buy buttons and drop-downs",
  [
    text("homeLabel", "Breadcrumb: home", "Home"),
    text("shopLabel", "Breadcrumb: shop (no category)", "Shop"),
    text("breadcrumbLabel", "Breadcrumb (read aloud)", "Breadcrumb"),
    text("quantityLabel", "Quantity heading", "QUANTITY"),
    text("decreaseLabel", "Less button (read aloud)", "Decrease quantity"),
    text("increaseLabel", "More button (read aloud)", "Increase quantity"),
    text("addToCartLabel", "Add button", "ADD TO BAG"),
    text("soldOutLabel", "Sold out word", "SOLD OUT"),
    text("unavailableLabel", "Unavailable word", "UNAVAILABLE"),
    text("saveLabel", "Save button", "Save to wishlist"),
    text("savedLabel", "Saved button", "Saved to wishlist"),
    text("photoLabel", "Photo button (read aloud)", "Photo"),
    text("ingredientsTitle", "First drop-down heading", "Ingredients"),
    shown(area("ingredientsText", "First drop-down words (used when the product has none)", "You can find the full ingredient list on the pack.")),
    text("howTitle", "Second drop-down heading", "How to Use"),
    shown(area("howText", "Second drop-down words (used when the product has none)", "Follow the directions on the pack, and try a small patch first if your skin is sensitive.")),
    text("shippingTitle", "Third drop-down heading", "Shipping & Returns"),
    shown(area("shippingText", "Third drop-down words (used when the product has none)", "Delivery options and costs are shown at checkout. Get in touch with any question about a return.")),
    text("relatedHeading", "Other products heading, first words", "COMPLETE YOUR"),
    text("relatedWide", "Heading words only shown on larger screens", "GLASS SKIN"),
    text("relatedEnd", "Heading, last words", "ROUTINE"),
  ],
  onProduct
);

const benefit = (n: 1 | 2 | 3, icon: string, title: string, body: string) => [
  image(`icon${n}`, `Point ${n} icon`, `${IMG}/icons/${icon}.svg`),
  shown(text(`title${n}`, `Point ${n} heading`, title)),
  shown(text(`text${n}`, `Point ${n} words`, body)),
];

const benefits = section(
  "dewe_benefits",
  "Product highlights",
  "Three short points under the buy box",
  [
    { key: "productIds", label: "Show on these products only (none picked: all)", type: "product_multi", defaultValue: [] },
    ...benefit(1, "leaf", "RICE-INSPIRED RITUAL", "Inspired by Korean skincare."),
    ...benefit(2, "droplet", "DEWY FINISH", "A silky, light serum texture."),
    ...benefit(3, "layers", "EASY TO LAYER", "Press in before water cream."),
  ],
  { supportsToggle: true, ...onProduct }
);

const productRoutine = section(
  "dewe_product_routine",
  "Product page routine",
  "Morning and evening tips at the bottom of the product page",
  [
    shown(text("title", "Heading", "THE {brand} ROUTINE")),
    shown(text("morningTitle", "First tip heading", "IN THE MORNING")),
    shown(area("morningText", "First tip words", "After cleansing, press serum into your skin. Follow with water cream and sunscreen.")),
    shown(text("eveningTitle", "Second tip heading", "IN THE EVENING")),
    shown(area("eveningText", "Second tip words", "Use the serum after cleansing and before finishing with your moisturiser.")),
  ],
  { supportsToggle: true, ...onProduct }
);

const cartWords = section(
  "cart_words",
  "Bag page and bag panel",
  "Words on the bag page and in the panel that opens after Add to bag",
  [
    text("title", "Bag heading", "YOUR BAG"),
    text("itemsOne", "One item ({count})", "{count} item"),
    text("itemsMany", "Several items ({count})", "{count} items"),
    text("continueLabel", "Keep shopping link", "Continue shopping"),
    text("emptyTitle", "Empty bag words", "Your bag is empty."),
    text("emptyButton", "Empty bag button", "SHOP ALL PRODUCTS"),
    text("removeLabel", "Remove", "Remove"),
    text("decreaseLabel", "Less button (read aloud, {product})", "Decrease {product}"),
    text("increaseLabel", "More button (read aloud, {product})", "Increase {product}"),
    text("summaryHeading", "Summary heading", "ORDER SUMMARY"),
    text("subtotalLabel", "Subtotal", "Subtotal"),
    text("shippingLabel", "Delivery row", "Estimated shipping"),
    text("shippingLater", "Delivery row, before checkout", "At checkout"),
    text("freeLabel", "Free word", "Free"),
    text("deliveryHeading", "Delivery choices heading", "Delivery"),
    text("discountLabel", "Discount row", "Discount"),
    text("discountPlaceholder", "Code box hint", "Promo code"),
    text("applyLabel", "Apply button", "APPLY"),
    text("noteLabel", "Order note", "Order note"),
    text("totalLabel", "Total", "Estimated total"),
    text("calculatingLabel", "While the total is worked out", "Calculating"),
    text("chooseDeliveryText", "Before a delivery option is chosen", "Choose a delivery option to continue."),
    text("checkoutLabel", "Checkout button", "PROCEED TO CHECKOUT"),
    text("secureLabel", "Small note with a lock (empty hides it)", ""),
    text("returnsLabel", "Delivery and returns link", "Shipping & Returns"),
    link("returnsLink", "Delivery and returns page (empty hides it)", "/shipping-and-returns"),
    text("alsoHeading", "Other products heading", "PAIRS WELL WITH"),
    text("addedText", "Message after adding ({product}, bag page stores)", "{product} added to your bag"),
    text("removedText", "Message after removing ({product})", "{product} removed from your bag"),
    text("promoEmptyText", "Message when the code box is empty", "Enter a promo code first."),
    sample(text("previewPromoText", "Preview message for a promo code", "Promo codes are not connected in this demo")),
    sample(text("previewCheckoutText", "Preview message for checkout", "Checkout is not connected in this demo")),
  ],
  { pages: ["cart"], previewPage: "cart" }
);

const searchWords = section("search_overlay", "Search", "The panel under the header", [
  text("emptyText", "No results words", "No products match your search."),
]);

const productCards = section("product_cards", "Product cards", "The buttons on every product card", [
  text("addLabel", "Add button", "ADD TO BAG"),
  text("chooseLabel", "Button when there are options", "CHOOSE OPTIONS"),
  text("soldOutLabel", "Sold out", "SOLD OUT"),
  text("saveLabel", "Save heart (read aloud)", "Save to wishlist"),
  text("removeLabel", "Saved heart (read aloud)", "Saved to wishlist"),
  text("removeSavedLabel", "Remove from the wishlist page", "Remove"),
  text("listLabel", "Row of products (read aloud)", "Recommended products"),
  sample(text("signupNote", "Newsletter: message after sign-up in previews", "Sign-up is not connected in this demo")),
]);

const collectionPage = section("collection_page", "Shop page", "Heading and sorting of the shop and category pages", [
  text("homeLabel", "Breadcrumb: home", "Home"),
  text("breadcrumbLabel", "Breadcrumb (read aloud)", "Breadcrumb"),
  text("title", "Heading of the whole catalogue", "ALL PRODUCTS"),
  text("crumbLabel", "Breadcrumb: whole catalogue", "All products"),
  text("countOne", "One product ({count})", "{count} item"),
  text("countMany", "Several products ({count})", "{count} items"),
  text("sortLabel", "Sort control", "Sort by"),
  text("sortFeaturedLabel", "Sort: your own order", "Featured"),
  text("sortNewestLabel", "Sort: newest", "Newest"),
  text("sortLowLabel", "Sort: cheapest first", "Price: low to high"),
  text("sortHighLabel", "Sort: dearest first", "Price: high to low"),
  text("emptyText", "Nothing to show", "Nothing here yet."),
]);

const wishlistWords = section("wishlist_words", "Wishlist page", "Heading and empty state of the saved items page", [
  text("title", "Heading", "WISHLIST"),
  text("emptyText", "Nothing saved yet", "Nothing saved yet."),
  text("emptyButton", "Button on the empty page", "Shop all"),
]);

const footerLinks = (rows: Array<[string, string]>) => rows.map(([label, url]) => ({ label, link: url }));
const linkColumn = (n: number, title: string, rows: Array<[string, string]>): ThemeFieldDefinition[] => [
  text(`col${n}Title`, `Column ${n} title`, title),
  {
    key: `col${n}Links`,
    label: `Column ${n} links`,
    type: "repeater",
    maxItems: 8,
    itemFields: [{ ...text("label", "Link words", ""), isSample: true }, link("link", "Link (a link with no page is hidden on your shop)", "")],
    isSample: true,
    defaultValue: footerLinks(rows),
  },
];

const footer = section(
  "footer",
  "Footer",
  "Newsletter sign-up, three link columns, social icons and the small print",
  [
    shown(text("newsHeading", "Newsletter heading", "JOIN THE GLOW CLUB")),
    shown(text("newsText", "Newsletter line", "Be first to see new arrivals.")),
    shown(text("placeholder", "Email box hint", "Enter your email address")),
    text("emailLabel", "Email box (read aloud)", "Email address"),
    text("buttonLabel", "Sign-up button", "SUBSCRIBE"),
    text("consentText", "Consent line under the box (optional)", ""),
    link("newsletterAction", "Send sign-ups to another service (optional web address)", ""),
    text("newsletterFieldName", "Email field name for that service", "email"),
    text("invalidEmailText", "Message for a wrong email address", "Enter a valid email address"),
    flag("showNewsletter", "Show the newsletter sign-up"),
    text("emptyLinkText", "Preview message for a link with no page yet ({page} is the link)", "The store adds its {page} page here"),
    ...linkColumn(1, "SHOP", [
      ["All Products", "/collections/all"],
      ["New Arrivals", "/collections/all"],
      ["Bestsellers", "/#bestsellers"],
      ["Gift Sets", ""],
    ]),
    ...linkColumn(2, "INFO", [
      ["Shipping & Returns", "/shipping-and-returns"],
      ["FAQ", "/faq"],
      ["Store Locator", ""],
      ["Contact Us", "/contact"],
    ]),
    ...linkColumn(3, "ABOUT", [
      ["Our Story", "/#story"],
      ["Glass Skin Guide", "/#routine"],
      ["Sustainability", ""],
      ["Press", ""],
    ]),
    flag("showSocial", "Show the social icons (links come from Dashboard > Settings)"),
    sample(text("copyrightText", "Small print (empty uses the year and store name)", "© 2026 DEWÉ SKIN")),
    text("privacyLabel", "Privacy link words", "Privacy Policy"),
    link("privacyLink", "Privacy page (empty hides it)", "/privacy-policy"),
    text("termsLabel", "Terms link words", "Terms of Service"),
    link("termsLink", "Terms page (empty hides it)", "/terms-of-service"),
  ],
  { supportsToggle: true }
);

const kit: ThemeDefinition = {
  ...base,
  starterPages: ["About", "Contact", "FAQ", "Shipping & Returns", "Privacy Policy", "Terms of Service"],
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
    bestsellers,
    philosophy,
    routine,
    productPage,
    benefits,
    productRoutine,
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
export const deweSkinTheme = theme;
export default theme;
