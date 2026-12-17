/**
 * Kerbline: editorial streetwear storefront with electric-lime accents and campaign drops.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/kerbline";

const base = createShopKitTheme({
  code: "kerbline",
  name: "Kerbline",
  description: "Editorial streetwear storefront with electric-lime accents and campaign drops.",
  cartWord: "cart",
  popularSearches: ["Yard Shell", "Cargo", "Tee", "Cap"],
  tokens: {
    background: "#EFEFEC",
    surface: "#FFFFFF",
    text: "#101110",
    muted: "#454943",
    accent: "#D9FF39",
    accentText: "#101110",
    border: "#CACCC4",
    headingFont: "Archivo Black",
    bodyFont: "Work Sans",
    labelFont: "Work Sans",
    radius: 0,
    buttonStyle: "solid",
  },
  content: {
    announcement: "",
    logoText: "KERBLINE",
    heroPanels: [],
    slider: { eyebrow: "", heading: "NEW ARRIVALS", linkLabel: "Shop all" },
    collections: { eyebrow: "", heading: "SHOP BY CATEGORY", tiles: [] },
    menuPanels: [],
    sizeGuide: {
      columns: "Size, Chest (cm), Length (cm), Sleeve (cm)",
      rows: [
        { size: "S", values: "112, 69, 63" },
        { size: "M", values: "118, 71, 64" },
        { size: "L", values: "124, 73, 65" },
        { size: "XL", values: "130, 75, 66" },
      ],
      fitHeading: "Fit notes",
      fitNotes: "Relaxed utility fit. Take your normal size for room to layer.",
    },
    specs: { heading: "Details", rows: [] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const area = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "textarea", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });
const image = (key: string, label: string, defaultValue = ""): ThemeFieldDefinition => ({ key, label, type: "image", defaultValue });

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
  { label: "Near the top", value: "center 30%" },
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

const hero = section(
  "kerbline_hero",
  "Campaign hero",
  "Split campaign hero with electric-lime eyebrow, headline, button and 7:4 photo",
  [
    sample(text("eyebrow", "Eyebrow", "DROP 01 / SWITCHYARD"), "New collection"),
    sample(area("heading", "Headline", "BUILT FOR\nTHE CITY."), "New collection"),
    sample(text("text", "Line under the headline", "Utility layers. Room to move.")),
    sample(text("buttonLabel", "Button words", "Shop the drop"), "Shop all"),
    link("link", "Button link", "/collections/all"),
    shown(image("image", "Photo", `${IMG}/hero.jpg`)),
    image("mobileImage", "Phone photo (optional)"),
    shown(text("imageAlt", "Photo description (for screen readers)", "Two models in black and electric-lime utility jackets and cargo trousers")),
    focus("focus", "Keep in view on a computer", "center"),
    focus("mobileFocus", "Keep in view on a phone", "center"),
  ],
  block
);

const featuredDrop = section(
  "kerbline_featured",
  "Featured drop",
  "Editorial photo beside a campaign heading, short story and dark button",
  [
    shown(image("image", "Photo", `${IMG}/featured-drop.png`)),
    shown(text("imageAlt", "Photo description (for screen readers)", "Model seated in black technical shell jacket and charcoal cargo trousers")),
    focus("focus", "Keep in view", "center"),
    sample(text("eyebrow", "Eyebrow", "FEATURED DROP"), "Featured"),
    sample(text("heading", "Heading", "SWITCHYARD"), "Featured collection"),
    sample(area("text", "Words", "Nylon shells and roomy cuts made for the spaces between stops.")),
    sample(text("buttonLabel", "Button words", "Explore the drop"), "Shop now"),
    link("link", "Button link", "/collections/all"),
  ],
  block
);

const categoriesSection = section(
  "kerbline_categories",
  "Shop by category",
  "Four-column row of category link tiles",
  [
    text("heading", "Heading", "SHOP BY CATEGORY"),
    {
      key: "items",
      label: "Category links",
      type: "repeater",
      maxItems: 8,
      itemFields: [
        { ...text("label", "Category name", ""), isSample: true },
        link("link", "Link", "/collections/all"),
      ],
      isDemo: true,
      isSample: true,
      defaultValue: [
        { label: "Outerwear", link: "/collections/all?cat=Outerwear" },
        { label: "Tees", link: "/collections/all?cat=Tops" },
        { label: "Bottoms", link: "/collections/all?cat=Bottoms" },
        { label: "Accessories", link: "/collections/all?cat=Accessories" },
      ],
    },
  ],
  block
);

const productCards = section("product_cards", "Product cards", "Sale badge wording", [
  text("saleLabel", "Sale badge", "Sale"),
]);

const collectionPage = section("collection_page", "Catalog page", "Heading, filter drawer, sorting and product grid", [
  text("homeLabel", "Breadcrumb: home", "Home"),
  text("shopLabel", "Breadcrumb: catalog", "Catalog"),
  sample(text("title", "Heading of the whole catalogue", "ALL PIECES"), "Shop all"),
  text("countOne", "One product ({count})", "{count} item"),
  text("countMany", "Several products ({count})", "{count} items"),
  text("filtersLabel", "Filters button", "Filters"),
  text("filtersTitle", "Filters drawer title", "Filters"),
  text("applyFiltersLabel", "Apply filters button", "Apply filters"),
  text("clearFiltersLabel", "Clear filters button", "Clear all"),
  { key: "showFilters", label: "Show filters control", type: "boolean", defaultValue: true },
  text("allLabel", "Button for every category", "All"),
  text("sortLabel", "Sort control", "Sort by"),
  text("sortFeaturedLabel", "Sort: featured", "Featured"),
  text("sortNewestLabel", "Sort: newest", "Newest"),
  text("sortLowLabel", "Sort: price low to high", "Price: low to high"),
  text("sortHighLabel", "Sort: price high to low", "Price: high to low"),
  text("emptyText", "Nothing to show", "No pieces match these filters."),
]);

const CART_FIELDS: ThemeFieldDefinition[] = [];

const CART_WORDS: Record<string, string> = {
  title: "YOUR CART",
  emptyTitle: "YOUR CART IS EMPTY",
  emptyText: "Nothing added yet.",
  continueLabel: "Continue shopping",
  checkoutLabel: "Checkout",
  discountPlaceholder: "Promo code",
  totalLabel: "Total",
};

const PRODUCT_FIELDS: ThemeFieldDefinition[] = [
  text("colourName", "Colour heading", "Colour"),
  text("sizeName", "Size heading", "Size"),
  text("outOfStockLabel", "Out of stock badge", "Out of stock"),
  text("readMoreLabel", "Read more", "Read more"),
  text("readLessLabel", "Read less", "Read less"),
  text("detailsHeading", "Details heading", "Details & materials"),
  text("deliveryHeading", "Delivery heading", "Delivery & returns"),
  { key: "lookProducts", label: "Related products (empty picks automatically)", type: "product_multi", defaultValue: [] },
];

const SIZE_GUIDE_FIELDS: ThemeFieldDefinition[] = [
  shown(text("intro", "Line above the table", "Garment measurements in centimetres")),
];

const UNSHOWN_PRODUCT_WORDS = ["quantityLabel", "skuLabel", "categoriesLabel", "newBadgeLabel", "relatedLinkLabel"];

const HEADER_FIELDS: ThemeFieldDefinition[] = [
  { key: "showWishlist", label: "Show wishlist", type: "boolean", defaultValue: true },
  { key: "showAccount", label: "Show account link", type: "boolean", defaultValue: true },
];

const FOOTER_LINKS = [
  { label: "Home", link: "/" },
  { label: "Catalog", link: "/collections/all" },
  { label: "About", link: "/about" },
  { label: "Privacy Policy", link: "/privacy" },
];

const FOOTER_FIELDS: ThemeFieldDefinition[] = [
  {
    key: "quickLinks",
    label: "Footer links",
    type: "repeater",
    maxItems: 8,
    itemFields: [{ ...text("label", "Link label", ""), isSample: true }, link("link", "Link", "")],
    isDemo: true,
    isSample: true,
    defaultValue: FOOTER_LINKS,
  },
];

const latestPosts: ThemeSectionDefinition = {
  id: "latest_posts",
  type: "latest_posts",
  label: "Latest posts",
  description: "Your newest blog posts, on plans with the blog",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  pages: ["home"],
  fields: [
    sample(text("title", "Heading", "DISPATCHES"), "Latest posts"),
    text("linkLabel", "Link to all posts (empty hides it)", "View all posts"),
    {
      key: "order",
      label: "Which posts to show",
      type: "select",
      defaultValue: "newest",
      options: [
        { value: "newest", label: "Newest first (automatic)" },
        { value: "chosen", label: "Choose posts" },
      ],
    },
    { key: "limit", label: "How many posts to show", type: "number", defaultValue: 3, min: 1, max: 12 },
    { key: "chosen", label: "Posts to show, in order", type: "post_multi", defaultValue: [] },
  ],
};

const journalPage: ThemeSectionDefinition = {
  id: "journal_page",
  type: "journal_page",
  label: "Blog page",
  description: "Heading and reading options of your blog, on plans with the blog",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    text("homeLabel", "Home link above the heading", "Home"),
    sample(text("title", "Heading", "DISPATCHES"), "Blog"),
    sample({ key: "intro", label: "Short line under the heading", type: "textarea", defaultValue: "Notes on drops, fabrics and city utility." }),
    { key: "showByline", label: "Show author and reading time on posts", type: "boolean", defaultValue: false },
  ],
};

function adapt(s: ThemeSectionDefinition): ThemeSectionDefinition[] {
  if (s.id === "announcement_bar") return [{ ...s, defaultEnabled: false }];
  if (s.id === "split_hero") return [hero];
  if (s.id === "collection_grid") return [featuredDrop, categoriesSection];
  if (s.id === "product_specs") return [];

  const fields = s.fields
    .filter((f) => s.type !== "product_page" || !UNSHOWN_PRODUCT_WORDS.includes(f.key))
    .filter((f) => s.id !== "header" || !["ctaLabel", "ctaLink", "iconStyle", "menuPanels"].includes(f.key))
    .filter((f) => s.id !== "footer" || !["style", "linksHeading", "followHeading", "contactHeading", "email", "phone", "brandDescription", "address"].includes(f.key))
    .filter((f) => s.id !== "product_slider" || f.key !== "eyebrow")
    .map((f): ThemeFieldDefinition => {
      if (s.id === "header" && f.key === "bagLabel") return { ...f, defaultValue: "Cart" };
      if (s.id === "product_slider" && f.key === "heading") return sample(f, "Latest products");
      if (s.id === "product_slider" && f.key === "limit") return { ...f, defaultValue: 4 };
      if (s.id === "newsletter" && f.key === "heading") return sample({ ...f, defaultValue: "GET DROP NOTES" }, "Newsletter");
      if (s.id === "newsletter" && f.key === "subheading") return sample({ ...f, defaultValue: "New releases and restocks by email." }, "Sign up for news by email.");
      if (s.id === "newsletter" && f.key === "emailPlaceholder") return { ...f, defaultValue: "Email address" };
      if (s.id === "newsletter" && f.key === "buttonLabel") return { ...f, defaultValue: "Subscribe" };
      if (s.id === "newsletter" && f.key === "successMessage") return { ...f, defaultValue: "Subscribed to drop notes." };
      if (s.id === "footer" && f.key === "brandName") return { ...f, defaultValue: "" };
      if (s.type === "size_guide" && f.key === "title") return { ...f, defaultValue: "Size guide" };
      if (s.type === "product_page" && f.key === "addToCartLabel") return { ...f, defaultValue: "Add to cart" };
      if (s.type === "product_page" && f.key === "relatedHeading") return sample({ ...f, defaultValue: "MORE FROM THE DROP" }, "You may also like");
      if (s.type === "product_page" && f.key === "deliveryLines") {
        return sample({ ...f, defaultValue: [{ text: "Standard delivery (2–4 working days) and Express options at checkout." }] });
      }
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
          : s.type === "size_guide"
            ? SIZE_GUIDE_FIELDS
            : s.id === "cart_words"
              ? CART_FIELDS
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
    freeDeliveryEnabled: false,
    upsellEnabled: false,
  },
  editableSections: (() => {
    const adapted = base.editableSections.flatMap(adapt);
    const byId = (id: string) => adapted.filter((s) => s.id === id);
    const rest = adapted.filter((s) => !["kerbline_hero", "kerbline_featured", "kerbline_categories", "product_slider"].includes(s.id));
    return [
      ...byId("kerbline_hero"),
      ...byId("kerbline_featured"),
      ...byId("kerbline_categories"),
      ...byId("product_slider"),
      latestPosts,
      ...rest,
      productCards,
      collectionPage,
      journalPage,
    ];
  })(),
};

const productPageDefaults = Object.fromEntries(
  kit.editableSections!.filter((s) => s.type === "product_page").flatMap((s) => s.fields.map((f) => [f.key, f.defaultValue]))
);

export const theme: ThemeDefinition = {
  ...kit,
  productPage: {
    ...productPageDefaults,
    showQuantity: false,
    showPriceInButton: false,
    showLowStockNote: false,
  } as ThemeDefinition["productPage"],
};
export const kerblineTheme = theme;
export default theme;
