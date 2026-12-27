/**
 * Overprint: loud black-and-white streetwear storefront with scrolling announcements,
 * outlined off-register headings, drop grids, promo popup, lookbook strip and quick cart drawer.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/overprint";

const base = createShopKitTheme({
  code: "overprint",
  name: "Overprint",
  description: "Loud streetwear storefront with scrolling announcements, drop grids and a quick cart drawer.",
  cartWord: "cart",
  popularSearches: ["Graphic tees", "Hoodies", "Caps"],
  tokens: {
    background: "#FFFFFF",
    surface: "#F4F4F4",
    text: "#0B0B0B",
    muted: "#5C5C5C",
    accent: "#0B0B0B",
    accentText: "#FFFFFF",
    border: "#D9D9D9",
    headingFont: "Anton",
    bodyFont: "Work Sans",
    labelFont: "IBM Plex Mono",
    radius: 2,
    buttonStyle: "solid",
  },
  content: {
    announcement: "Second Pass Collection Out Now",
    logoText: "DEAD REGISTER",
    heroPanels: [],
    slider: { eyebrow: "", heading: "SHOP NEW DROPS", linkLabel: "View all" },
    collections: { eyebrow: "", heading: "COLLECTIONS", tiles: [] },
    menuPanels: [],
    sizeGuide: {
      columns: "Size, Chest, Length, Sleeve",
      rows: [
        { size: "XS", values: "53, 66, 21" },
        { size: "S", values: "55, 68, 22" },
        { size: "M", values: "57, 70, 23" },
        { size: "L", values: "59, 72, 24" },
        { size: "XL", values: "61, 74, 25" },
        { size: "2XL", values: "63, 76, 26" },
      ],
      fitHeading: "How to measure",
      fitNotes: "Measure a tee laid flat. Chest is measured from armpit to armpit.",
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

const sample = (field: ThemeFieldDefinition, liveValue = ""): ThemeFieldDefinition => ({
  ...field,
  isDemo: true,
  isSample: true,
  ...(liveValue ? { liveValue } : {}),
});

const shown = (field: ThemeFieldDefinition): ThemeFieldDefinition => {
  const { isDemo: _demo, liveValue: _live, ...rest } = field;
  return { ...rest, isSample: true };
};

const FOCUS = [
  { label: "Centre", value: "center" },
  { label: "Top", value: "center top" },
  { label: "Near the top", value: "center 22%" },
  { label: "Bottom", value: "center bottom" },
  { label: "Left", value: "left center" },
  { label: "Right", value: "right center" },
];
const focus = (key: string, label: string, defaultValue = "center"): ThemeFieldDefinition => ({ key, label, type: "select", defaultValue, options: FOCUS });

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

const block = { supportsToggle: true, reorderable: true, pages: ["home"] as ThemeSectionDefinition["pages"] };

const overprintDrops = section(
  "overprint_drops",
  "Drop grid",
  "Four-column drop grid with outlined heading, sale badges, colour dots and View all button",
  [
    sample(text("heading", "Heading", "SHOP NEW DROPS"), "New arrivals"),
    sample(text("linkLabel", "Button words", "View all"), "Shop all"),
    link("link", "Button link", "/collections/all"),
    { key: "limit", label: "Products shown", type: "number", defaultValue: 8, min: 2, max: 16 },
    { key: "products", label: "Hand-picked products (empty shows latest)", type: "product_multi", defaultValue: [] },
    text("emptyText", "Words before you add products", "No products here yet."),
  ],
  block
);

const overprintCollections = section(
  "overprint_collections",
  "Collection tiles",
  "Three rounded editorial photo tiles with corner arrows",
  [
    {
      key: "tiles",
      label: "Tiles",
      type: "repeater",
      maxItems: 6,
      isSample: true,
      itemFields: [
        shown(text("title", "Title", "")),
        shown(image("image", "Photo", "")),
        shown(text("alt", "Photo description", "")),
        link("link", "Link", "/collections/all"),
        focus("focus", "Keep in view", "center 22%"),
      ],
      defaultValue: [
        { title: "The collection", image: `${IMG}/collections/press-room.jpg`, alt: "Person in a printed T-shirt in a print shop", link: "/collections/all", focus: "center 22%" },
        { title: "Shop all", image: `${IMG}/collections/concrete-club.jpg`, alt: "Person in a hoodie under a concrete bridge", link: "/collections/all", focus: "center 22%" },
        { title: "Take a look", image: `${IMG}/collections/after-hours.jpg`, alt: "Person in a cap and T-shirt on a stairwell at night", link: "/collections/all", focus: "center 22%" },
      ],
    },
  ],
  block
);

const overprintSecondPass = section(
  "overprint_second_pass",
  "Second Pass row",
  "Horizontal sliding product row with square desktop arrow controls",
  [
    sample(text("heading", "Heading", "SECOND PASS"), "Featured"),
    sample(text("linkLabel", "Button words", "View all"), "View all"),
    link("link", "Button link", "/collections/all"),
    { key: "limit", label: "Products shown", type: "number", defaultValue: 5, min: 2, max: 12 },
    { key: "products", label: "Hand-picked products (empty shows catalogue)", type: "product_multi", defaultValue: [] },
  ],
  block
);

const overprintStory = section(
  "overprint_story",
  "Brand story banner",
  "Full-width print studio photo with two-tone heading, short story and button",
  [
    shown(image("image", "Desktop photo", `${IMG}/story/studio-desktop.jpg`)),
    shown(image("mobileImage", "Phone photo", `${IMG}/story/studio-mobile.jpg`)),
    shown(text("imageAlt", "Photo description", "Printmaker pulling ink across a screen inside the studio")),
    sample(text("headingLine1", "Heading line 1", "BUILT ON"), "OUR"),
    sample(text("headingLine2", "Heading line 2 (accent)", "THE PRESS."), "STORY."),
    sample(area("text", "Short story", "From first pull to final pass. A look inside our print room."), "A look behind the brand."),
    sample(text("buttonLabel", "Button words", "Inside the studio"), "Learn more"),
    link("link", "Button link", "/about"),
  ],
  block
);

const overprintClassics = section(
  "overprint_classics",
  "Classics row",
  "Curved overlapping section with centred outlined heading, sliding product row and View all button",
  [
    sample(text("heading", "Heading", "SHOP CLASSICS"), "Classics"),
    sample(text("linkLabel", "Button words", "View all"), "Shop all"),
    link("link", "Button link", "/collections/all"),
    { key: "limit", label: "Products shown", type: "number", defaultValue: 5, min: 2, max: 12 },
    { key: "products", label: "Hand-picked products (empty shows catalogue)", type: "product_multi", defaultValue: [] },
  ],
  block
);

const overprintLogos = section(
  "overprint_logos",
  "Logo strip",
  "Scrolling strip of partner or stockist marks (hidden on live stores until real logos are added)",
  [
    bool("scroll", "Scroll continuously", true),
    {
      key: "logos",
      label: "Logos (2 to 8)",
      type: "repeater",
      maxItems: 8,
      isDemo: true,
      isSample: true,
      itemFields: [
        text("name", "Name", ""),
        image("image", "Logo image", ""),
        link("link", "Link (optional)", ""),
      ],
      defaultValue: [
        { name: "Quiet Mesh", image: `${IMG}/logos/quiet-mesh.svg`, link: "" },
        { name: "Curb Index", image: `${IMG}/logos/curb-index.svg`, link: "" },
        { name: "Void Press", image: `${IMG}/logos/void-press.svg`, link: "" },
        { name: "Late Frame", image: `${IMG}/logos/late-frame.svg`, link: "" },
        { name: "Ink Parcel", image: `${IMG}/logos/ink-parcel.svg`, link: "" },
        { name: "Wrong Turn", image: `${IMG}/logos/wrong-turn.svg`, link: "" },
      ],
    },
  ],
  block
);

const overprintPromoPopup = section(
  "overprint_promo_popup",
  "Promo popup & tab",
  "First-order offer popup and bottom-right corner tab. Stays hidden on live stores until you type a discount code. Use one that is active in your discounts.",
  [
    bool("showTab", "Show bottom-right corner tab on product pages", true),
    sample(text("tabLabel", "Corner tab words", "Offer"), "Offer"),
    sample(text("eyebrow", "Eyebrow", "First print"), "Your offer"),
    sample(text("headline", "Headline", "SPECIAL OFFER"), "SPECIAL OFFER"),
    sample(text("copy", "Short line", "Use this code in your cart."), "Use this code in your cart."),
    text("code", "Discount code (must match an active code)", ""),
    sample(text("buttonLabel", "Button words", "Shop the drop"), "Shop now"),
    link("buttonLink", "Button link", "/collections/all"),
    sample(text("dismissLabel", "Dismiss link words", "No thanks"), "No thanks"),
    text("copiedLabel", "Words after copying the code", "COPIED"),
    { key: "delaySeconds", label: "Auto-open delay (seconds, 0 = manual only)", type: "number", defaultValue: 4, min: 0, max: 30 },
    shown(image("image", "Desktop background art", `${IMG}/promo/promo-art-610.svg`)),
    shown(image("mobileImage", "Phone background art", `${IMG}/promo/promo-art-350.svg`)),
  ],
  { supportsToggle: true, defaultEnabled: true, reorderable: false, pages: ["home", "product"] }
);

const overprintLookbook = section(
  "overprint_lookbook",
  "Product lookbook strip",
  "Rounded square lookbook gallery shown at the bottom of product pages",
  [
    sample(text("heading", "Heading", "IN THE LOOKBOOK"), "Lookbook"),
    bool("scroll", "Allow horizontal scrolling", true),
    {
      key: "photos",
      label: "Photos (4 to 12)",
      type: "repeater",
      maxItems: 12,
      isSample: true,
      itemFields: [
        shown(image("image", "Photo", "")),
        shown(text("alt", "Photo description", "")),
        link("link", "Link (optional)", ""),
      ],
      defaultValue: [
        { image: `${IMG}/lookbook/tram-platform.jpg`, alt: "Graphic tee photographed on a tram platform", link: "" },
        { image: `${IMG}/lookbook/rotation-detail.jpg`, alt: "Close-up of registration mark print on sleeve", link: "" },
        { image: `${IMG}/lookbook/ramp.jpg`, alt: "Heavyweight hoodie and trousers at a skate ramp", link: "" },
        { image: `${IMG}/lookbook/proof-cap-detail.jpg`, alt: "Close-up of embroidered crosshair cap", link: "" },
        { image: `${IMG}/lookbook/target-back.jpg`, alt: "Back view of Target Tee graphic print", link: "" },
        { image: `${IMG}/lookbook/orbit-trouser-detail.jpg`, alt: "Olive work trousers detail with printed mark", link: "" },
        { image: `${IMG}/lookbook/underpass.jpg`, alt: "Portrait in concrete underpass", link: "" },
        { image: `${IMG}/lookbook/nightshift-portrait.jpg`, alt: "Portrait inside the print shop", link: "" },
      ],
    },
  ],
  { supportsToggle: true, defaultEnabled: true, reorderable: false, pages: ["product"] }
);

const overprintColours = section(
  "overprint_colours",
  "Colours by area",
  "Customise every main colour area. Clear any field or click Reset in theme settings to return to default black and white.",
  [
    color("annBg", "Announcement bar background", "#0B0B0B"),
    color("annText", "Announcement bar text", "#FFFFFF"),
    color("navBg", "Header background", "#FFFFFF"),
    color("navText", "Header text & icons", "#0B0B0B"),
    color("navBorder", "Header bottom line", "#D9D9D9"),
    color("btnBg", "Buttons background", "#0B0B0B"),
    color("btnText", "Buttons text", "#FFFFFF"),
    color("btnEdge", "Buttons hard bottom edge", "#5C5C5C"),
    color("badgeBg", "Sale & save badge background", "#0B0B0B"),
    color("badgeText", "Sale & save badge text", "#FFFFFF"),
    color("headingOutline", "Heading outline & offset ink", "#0B0B0B"),
    color("drawerBg", "Cart drawer background", "#FFFFFF"),
    color("drawerText", "Cart drawer text", "#0B0B0B"),
    color("popupBg", "Popup & tab background", "#0B0B0B"),
    color("popupText", "Popup & tab text", "#FFFFFF"),
    color("popupBtnBg", "Popup button background", "#FFFFFF"),
    color("popupBtnText", "Popup button text", "#0B0B0B"),
    color("footerBg", "Footer background", "#0B0B0B"),
    color("footerText", "Footer text & links", "#FFFFFF"),
    color("errorInk", "Form error ink", "#952328"),
  ]
);

const productCards = section("product_cards", "Product cards", "Sale badge and hover CTA wording", [
  text("saleLabel", "Sale badge", "Sale"),
  text("soldOutLabel", "Sold out badge", "Sold out"),
  text("hoverCtaLabel", "Hover button words", "View product"),
]);

const collectionPage = section("collection_page", "Catalog page", "Heading, product count and product grid", [
  text("homeLabel", "Breadcrumb: home", "Home"),
  sample(text("shopLabel", "Breadcrumb: catalog", "All drops"), "Shop"),
  sample(text("title", "Heading of the whole catalogue", "ALL DROPS"), "Shop all"),
  text("countOne", "One product ({count})", "{count} item"),
  text("countMany", "Several products ({count})", "{count} items"),
  text("emptyText", "Nothing to show", "No products here yet."),
]);

const wishlistPage = section("wishlist_page", "Wishlist page", "Heading, saved count and the words shown when nothing is saved", [
  text("title", "Heading", "YOUR WISHLIST"),
  text("countOne", "One product ({count})", "{count} saved item"),
  text("countMany", "Several products ({count})", "{count} saved items"),
  text("emptyTitle", "Empty: heading", "Nothing saved yet"),
  text("emptyText", "Empty: line", "Save a piece to find it here later."),
  sample(text("emptyButton", "Empty: button words", "Shop New Drops"), "Shop all"),
  link("emptyLink", "Empty: button link", "/collections/all"),
]);

const SEARCH_FIELDS: ThemeFieldDefinition[] = [
  text("placeholder", "Search box hint", "Search products"),
  text("popularHeading", "Popular searches heading", "Quick search"),
  text("resultOne", "One result ({count})", "{count} result"),
  text("resultMany", "Several results ({count})", "{count} results"),
  text("allLabel", "Button under the results", "View all products"),
  text("emptyText", "Nothing found ({query})", "No products found for “{query}”."),
];

const CART_WORDS: Record<string, string> = {
  title: "CART",
  emptyTitle: "YOUR CART IS EMPTY",
  emptyText: "Find your next piece in New Drops.",
  continueLabel: "Shop New Drops",
  checkoutLabel: "CHECKOUT",
  discountPlaceholder: "Discount code",
  totalLabel: "Total",
};

const PRODUCT_FIELDS: ThemeFieldDefinition[] = [
  text("colourName", "Colour heading", "Colour"),
  text("sizeName", "Size heading", "Size"),
  sample(text("crumbLabel", "Breadcrumb: shop link", "New drops"), "Shop"),
  text("saveLabel", "Saving tag ({amount})", "SAVE {amount}"),
  text("oneSizeLabel", "One size words", "One size"),
  text("selectSizeLabel", "Line under the sizes", "Select a size"),
  text("missingSizeLabel", "When no size is picked", "Please select a size first."),
  text("selectedSizeLabel", "Picked size ({size})", "Selected size {size}"),
  text("soldOutHint", "Sold out size ({size})", "{size} is sold out."),
  text("outOfStockInLabel", "Button for a sold out size ({size})", "OUT OF STOCK IN {size}"),
  text("outOfStockLabel", "Out of stock words", "Out of stock"),
  text("saveWishLabel", "Save to wishlist words", "Save to wishlist"),
  text("savedWishLabel", "Saved words", "Saved to wishlist"),
  sample(text("trust1", "Trust row item 1", "Heavyweight cotton"), ""),
  sample(text("trust2", "Trust row item 2", "Screen printed"), ""),
  sample(text("trust3", "Trust row item 3", "Tracked delivery"), ""),
  text("fabricHeading", "Accordion 1 heading", "Fabric & care"),
  sample(area("fabricDefault", "Accordion 1 default text (when product has no custom text)", "100% heavyweight cotton. Wash inside out at 30°C and line dry. Avoid ironing directly over the print."), ""),
  sample(text("fitHeading", "Accordion 2 heading", "Fit & measurements"), "Fit notes"),
  sample(area("fitDefault", "Accordion 2 default text", "Boxy fit with dropped shoulders. Measure a tee laid flat and compare it with the size guide."), ""),
  sample(text("deliveryHeading", "Accordion 3 heading", "Shipping & returns"), "Delivery"),
  sample(area("deliveryDefault", "Accordion 3 default text", "Tracked delivery options shown in your cart drawer at checkout."), ""),
  { key: "lookProducts", label: "Related products (empty picks automatically)", type: "product_multi", defaultValue: [] },
];

const ANNOUNCEMENT_EXTRA: ThemeFieldDefinition[] = [
  text("marqueeSecondText", "Second scrolling message (opens the offer popup)", ""),
  bool("scroll", "Scroll announcement bar", true),
];

const HEADER_FIELDS: ThemeFieldDefinition[] = [
  text("menuHeading", "Heading inside the menu", "Shop"),
  bool("showWishlist", "Show wishlist", true),
];

const FOOTER_FIELDS: ThemeFieldDefinition[] = [
  text("shopHeading", "First links heading", "Shop"),
  text("helpHeading", "Second links heading", "Help"),
  {
    key: "shopLinks",
    label: "Shop links column",
    type: "repeater",
    maxItems: 6,
    isSample: true,
    itemFields: [text("label", "Link label", ""), link("link", "Link", "")],
    defaultValue: [
      { label: "New drops", link: "/collections/all" },
      { label: "Collections", link: "/collections/all" },
      { label: "Our story", link: "/about" },
    ],
  },
  {
    key: "helpLinks",
    label: "Help links column",
    type: "repeater",
    maxItems: 6,
    isSample: true,
    itemFields: [text("label", "Link label", ""), link("link", "Link", "")],
    defaultValue: [
      { label: "Contact", link: "/contact" },
      { label: "Shipping & returns", link: "/shipping" },
      { label: "Privacy", link: "/privacy" },
    ],
  },
];

const CART_FIELDS: ThemeFieldDefinition[] = [
  text("deliveryLabel", "Delivery row", "Delivery options"),
  text("chooseDeliveryButton", "Checkout button before delivery is chosen", "Choose delivery"),
  text("chooseDeliveryText", "Before a delivery option is chosen", "Pick a delivery option to see your total."),
  text("secureLabel", "Line under the checkout button", "Secure checkout by Stripe"),
];

function adapt(s: ThemeSectionDefinition): ThemeSectionDefinition[] {
  if (["split_hero", "collection_grid", "product_slider", "product_specs", "newsletter"].includes(s.id)) return [];
  if (s.id === "announcement_bar") {
    return [{
      ...s,
      defaultEnabled: true,
      fields: [
        ...s.fields
          .filter((f) => !["linkLabel", "backgroundColor", "textColor"].includes(f.key))
          .map((f) => (f.key === "text" ? sample(f) : f)),
        ...ANNOUNCEMENT_EXTRA,
      ],
    }];
  }

  const fields = s.fields
    .filter((f) => s.id !== "header" || !["ctaLabel", "ctaLink", "iconStyle", "menuPanels"].includes(f.key))
    .filter((f) => s.id !== "footer" || !["style", "linksHeading", "followHeading", "contactHeading", "email", "phone", "brandDescription", "address"].includes(f.key))
    .filter(
      (f) =>
        s.type !== "product_page" ||
        ![
          "unavailableLabel",
          "buyNowLabel",
          "addingLabel",
          "quantityLabel",
          "skuLabel",
          "lowStockText",
          "lowStockOptionText",
          "categoriesLabel",
          "newBadgeLabel",
          "relatedLinkLabel",
          "deliveryLines",
        ].includes(f.key)
    )
    .map((f): ThemeFieldDefinition => {
      if (s.id === "header" && f.key === "bagLabel") return { ...f, defaultValue: "Cart" };
      if (s.id === "footer" && f.key === "brandName") return { ...f, defaultValue: "" };
      if (s.type === "size_guide" && f.key === "title") return { ...f, defaultValue: "Size guide" };
      if (s.type === "product_page" && f.key === "addToCartLabel") return { ...f, defaultValue: "Add to cart" };
      if (s.type === "product_page" && f.key === "relatedHeading") return sample({ ...f, defaultValue: "ADD THESE TO THE FIT" }, "You may also like");
      if (s.type === "size_guide" && f.key === "columns") return sample(f, "Size");
      if (s.type === "size_guide" && f.key === "fitHeading") return sample(f, "");
      if (s.id === "cart_words" && f.key === "emptyText") return sample({ ...f, defaultValue: CART_WORDS.emptyText }, "Nothing added yet.");
      if (s.id === "cart_words" && f.key === "continueLabel") return sample({ ...f, defaultValue: CART_WORDS.continueLabel }, "Continue shopping");
      if (s.id === "cart_words" && f.key in CART_WORDS) return { ...f, defaultValue: CART_WORDS[f.key] };
      return f;
    });

  const extra =
    s.id === "header"
      ? HEADER_FIELDS
      : s.id === "footer"
        ? FOOTER_FIELDS
        : s.type === "product_page"
          ? PRODUCT_FIELDS
          : s.id === "search_overlay"
            ? SEARCH_FIELDS
          : s.id === "cart_words"
            ? CART_FIELDS
          : s.type === "size_guide"
            ? [shown(text("intro", "Line above the table", "Garment measurements in centimetres."))]
            : [];
  const own = new Set(extra.map((f) => f.key));
  return [{ ...s, fields: [...fields.filter((f) => !own.has(f.key)), ...extra] }];
}

const kit: ThemeDefinition = {
  ...base,
  typography: "display",
  supportsWishlist: true,
  cartDrawer: {
    ...base.cartDrawer,
    orderNoteEnabled: false,
    freeDeliveryEnabled: true,
    upsellEnabled: true,
    upsellHeading: "You may also like",
    freeDeliveryRemainingMessage: "{amount} to free UK delivery",
    freeDeliveryUnlockedMessage: "Free UK delivery unlocked",
  },
  editableSections: (() => {
    const adapted = base.editableSections.flatMap(adapt);
    return [
      overprintDrops,
      overprintCollections,
      overprintSecondPass,
      overprintStory,
      overprintClassics,
      overprintLogos,
      overprintPromoPopup,
      overprintLookbook,
      overprintColours,
      ...adapted,
      productCards,
      collectionPage,
      wishlistPage,
    ];
  })(),
};

const productPageDefaults = Object.fromEntries(
  kit.editableSections!.filter((s) => s.type === "product_page").flatMap((s) => s.fields.map((f) => [f.key, f.defaultValue]))
);

export const theme: ThemeDefinition = {
  ...kit,
  ownsAnnouncementBar: true,
  productPage: {
    ...productPageDefaults,
    showQuantity: false,
    showPriceInButton: false,
    showLowStockNote: false,
  } as ThemeDefinition["productPage"],
};
export const overprintTheme = theme;
export default theme;
