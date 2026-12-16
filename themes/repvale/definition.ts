/**
 * REPVALE: the gym wear shop theme (black and white), built on the shop kit.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/repvale";

const base = createShopKitTheme({
  code: "repvale",
  name: "REPVALE",
  tokens: {
    background: "#ffffff",
    surface: "#eeeeee",
    text: "#111111",
    muted: "#555555",
    accent: "#111111",
    accentText: "#ffffff",
    border: "#c9c9c9",
    headingFont: "Plus Jakarta Sans",
    bodyFont: "DM Sans",
    labelFont: "IBM Plex Mono",
    radius: 0,
    buttonStyle: "solid",
  },
  content: {
    announcement: "The studio drop is here",
    logoText: "REPVALE",
    heroPanels: [
      { image: `${IMG}/hero-left.webp`, eyebrow: "", heading: "", text: "", buttonLabel: "", buttonLink: "" },
      { image: `${IMG}/hero-right.webp`, eyebrow: "", heading: "", text: "", buttonLabel: "", buttonLink: "" },
    ],
    slider: { eyebrow: "", heading: "The studio edit", linkLabel: "View all" },
    collections: {
      eyebrow: "",
      heading: "What are you looking for?",
      tiles: [
        { image: `${IMG}/cat-leggings.webp`, title: "Leggings", text: "", buttonLabel: "", link: "/collections/all" },
        { image: `${IMG}/cat-tops.webp`, title: "Training tops", text: "", buttonLabel: "", link: "/collections/all" },
        { image: `${IMG}/cat-shorts.webp`, title: "Shorts", text: "", buttonLabel: "", link: "/collections/all" },
        { image: `${IMG}/cat-layers.webp`, title: "Layers", text: "", buttonLabel: "", link: "/collections/all" },
      ],
    },
    menuPanels: [],
    sizeGuide: {
      columns: "Size, Bust, Waist",
      rows: [
        { size: "XS", values: "80–84, 61–65" },
        { size: "S", values: "85–89, 66–70" },
        { size: "M", values: "90–94, 71–75" },
        { size: "L", values: "95–100, 76–81" },
        { size: "XL", values: "101–108, 82–89" },
      ],
      fitHeading: "Fit notes",
      fitNotes: "Close fit. Between sizes? Compare your bust and waist measurements with the size guide.",
    },
    specs: { heading: "Fabric & care", rows: [{ label: "Care", value: "Wash cold with like colours. No softener.", category: "" }] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });

/**
 * Generic sample content (tile names, sizes, care, photo descriptions): a live website
 * shows it too, so the owner has something to edit. Only claims and campaign words are
 * held back (isDemo).
 */
const shown = ({ isDemo: _demo, liveValue: _live, ...field }: ThemeFieldDefinition): ThemeFieldDefinition => ({
  ...field,
  isSample: true,
});

/** Fields a section has on top of the kit's. */
const EXTRA_FIELDS: Record<string, ThemeFieldDefinition[]> = {
  header: [
    { key: "showWishlist", label: "Show wishlist", type: "boolean", defaultValue: true },
    link("pinterestLink", "Pinterest link (empty hides it)", ""),
    text("accountLabel", "Account link word", "My account"),
    link("accountLink", "Account link", ""),
  ],
  product_slider: [
    { key: "intro", label: "Short line under the heading", type: "textarea", defaultValue: "Ribbed staples and layers for your next session.", isDemo: true, isSample: true },
  ],
  collection_grid: [
    { key: "grayscale", label: "Show the photos in black and white", type: "boolean", defaultValue: true },
  ],
  split_hero: [
    { key: "heading", label: "Headline (one word or phrase per line)", type: "textarea", defaultValue: "Train\nReset\nRepeat", isDemo: true, isSample: true, liveValue: "New collection" },
    { key: "linkLabel", label: "Link label", type: "text", defaultValue: "Shop the drop", isDemo: true, isSample: true, liveValue: "Shop all" },
    link("link", "Link", "/collections/all"),
    {
      key: "headingColour",
      label: "Headline colour over the photos (computers)",
      type: "select",
      defaultValue: "dark",
      options: [
        { label: "Dark", value: "dark" },
        { label: "White", value: "light" },
      ],
    },
    { key: "grayscale", label: "Show the photos in black and white", type: "boolean", defaultValue: true },
  ],
};

/** Words and sample content of the product page, on top of the kit's. */
const PRODUCT_FIELDS: ThemeFieldDefinition[] = [
  text("chooseOptionLabel", "Above an option not yet picked ({option})", "Choose {option}"),
  text("selectOptionLabel", "Add button before an option is picked ({option})", "Select a {option}"),
  { key: "photoNames", label: "Photo names, in order, separated by commas", type: "text", defaultValue: "Front, Back, Rib detail, Side", isDemo: true, isSample: true },
  text("deliveryHeading", "Delivery and returns heading", "Delivery & returns"),
  text("reviewsHeading", "Reviews heading", "Customer reviews"),
  text("reviewCountOne", "One review ({count})", "{count} review"),
  text("reviewCountMany", "Several reviews ({count})", "{count} reviews"),
  text("sampleCountLabel", "Count of the sample reviews ({count})", "{count} sample reviews"),
  text("ratedLabel", "Rating, read aloud ({average})", "Rated {average} out of 5"),
  {
    key: "sampleReviews",
    label: "Sample reviews (shown in previews only)",
    type: "repeater",
    maxItems: 6,
    itemFields: [
      { key: "name", label: "Name", type: "text", defaultValue: "", isDemo: true, isSample: true },
      { key: "rating", label: "Rating out of 5", type: "text", defaultValue: "5" },
      { key: "text", label: "Review", type: "textarea", defaultValue: "", isDemo: true, isSample: true },
    ],
    isDemo: true,
    isSample: true,
    defaultValue: [
      { name: "Alia B.", rating: "5", text: "The rib tank stays put when I reach overhead." },
      { name: "Marin C.", rating: "5", text: "The size guide helped me find a close fit." },
      { name: "Rory K.", rating: "4", text: "Great for layering. I’d size up between sizes." },
    ],
  },
  { key: "lookProducts", label: "Products under the reviews (empty picks them for you)", type: "product_multi", defaultValue: [] },
];

/** Sample text about products: it shows on live websites, so the editor label says it is not about the owner's own. */
const productSample = (field: ThemeFieldDefinition): ThemeFieldDefinition =>
  shown({ ...field, label: `${field.label} (sample, replace with your own)` });

/** The size window: lines above and below the sample table. */
const SIZE_GUIDE_FIELDS: ThemeFieldDefinition[] = [
  productSample(text("intro", "Line above the table", "Body measurements in centimetres")),
  productSample(text("note", "Line under the table", "Measure around the fullest part of your bust.")),
];

/** Sample headings: a live website shows the plain words until the owner changes them. */
const SAMPLE_HEADINGS: Record<string, Record<string, string>> = {
  product_slider: { heading: "New arrivals" },
  collection_grid: { heading: "Shop by category" },
};

const FOCUS = [
  { label: "Centre", value: "center" },
  { label: "Top", value: "center top" },
  { label: "Bottom", value: "center bottom" },
  { label: "Left", value: "left center" },
  { label: "Right", value: "right center" },
];
const focus = (key: string, label: string): ThemeFieldDefinition => ({ key, label, type: "select", defaultValue: "center", options: FOCUS });

/** The kit's photo panels carry their own words; this design has one headline for all of them. */
const HERO_PANEL_KEYS = ["image", "mobileImage", "imageAlt"];
const HERO_ALTS = [
  "Model in a ribbed training top and leggings, stepping up onto a block",
  "Model in a black training set with a jacket tied at the waist",
];

function heroPanels(field: ThemeFieldDefinition): ThemeFieldDefinition {
  const rows = (field.defaultValue as Record<string, string>[]).map((row, i) => ({
    image: row.image,
    imageAlt: HERO_ALTS[i] ?? "",
    focus: i === 1 ? "center top" : "center", // The second sample photo is cropped at the head when centred.
    mobileFocus: i === 1 ? "right center" : "center",
  }));
  return {
    ...shown(field),
    defaultValue: rows,
    // A live website keeps the sample photos and their descriptions.
    itemFields: [
      ...(field.itemFields ?? []).filter((f) => HERO_PANEL_KEYS.includes(f.key)),
      focus("focus", "Keep in view on a computer"),
      focus("mobileFocus", "Keep in view on a phone"),
    ],
  };
}

/** Header button of the kit, not part of this design: left empty. */
const EMPTY_BY_DEFAULT: Record<string, string[]> = { header: ["ctaLabel", "ctaLink"] };

/** Where each sample category photo is framed. */
const TILE_FOCUS = ["center 35%", "center 35%", "center 45%", "center 30%"];

function categoryTiles(field: ThemeFieldDefinition): ThemeFieldDefinition {
  return {
    ...shown(field),
    defaultValue: (field.defaultValue as Record<string, string>[]).map((row, i) => ({ ...row, focus: TILE_FOCUS[i] ?? "center" })),
    itemFields: [
      ...(field.itemFields ?? []),
      { key: "focus", label: "Keep in view", type: "select", defaultValue: "center", options: [...FOCUS, ...TILE_FOCUS_OPTIONS] },
    ],
  };
}

const TILE_FOCUS_OPTIONS = [
  { label: "A little above centre", value: "center 45%" },
  { label: "Upper third", value: "center 35%" },
  { label: "Near the top", value: "center 30%" },
];

/** Two editorial tiles under the product row. */
const PAIR = [
  {
    image: `${IMG}/set-full.webp`,
    imageAlt: "Model standing in a ribbed training top and leggings",
    linkLabel: "Shop training sets",
    link: "/collections/all",
    caption: "Ribbed staples\nfor studio days",
    largeImage: `${IMG}/set-portrait.webp`,
    largeImageAlt: "Close portrait of a model in a ribbed training top",
  },
  {
    image: `${IMG}/layers-full.webp`,
    imageAlt: "Model standing in a warm-up jacket and trousers",
    linkLabel: "Shop warm-up layers",
    link: "/collections/all",
    caption: "Soft layers\nfor after training",
    largeImage: `${IMG}/layers-portrait.webp`,
    largeImageAlt: "Model sitting in a warm-up jacket after training",
  },
];

const sample = (field: ThemeFieldDefinition, liveValue = ""): ThemeFieldDefinition => ({
  ...field,
  isDemo: true,
  isSample: true,
  ...(liveValue ? { liveValue } : {}),
});
const image = (key: string, label: string): ThemeFieldDefinition => ({ key, label, type: "image", defaultValue: "" });

const editorialPair: ThemeSectionDefinition = {
  id: "editorial_pair",
  type: "editorial_pair",
  label: "Editorial pair",
  description: "Two tiles, each with a full-length photo, a large portrait and a link",
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  fields: [
    sample({
      key: "panels",
      label: "Tiles",
      type: "repeater",
      maxItems: 4,
      itemFields: [
        image("image", "Full-length photo"),
        shown(text("imageAlt", "Full-length photo description (for screen readers)", "")),
        image("largeImage", "Large photo"),
        shown(text("largeImageAlt", "Large photo description (for screen readers)", "")),
        sample(text("linkLabel", "Link label", ""), "Shop all"),
        link("link", "Link", ""),
        sample({ key: "caption", label: "Caption (a new line starts a new row)", type: "textarea", defaultValue: "" }),
      ],
      defaultValue: PAIR,
    }),
    { key: "grayscale", label: "Show the photos in black and white", type: "boolean", defaultValue: true },
  ],
};

/** The bag's own wording. */
const BAG_WORDS: Record<string, string> = {
  emptyTitle: "Your bag is empty.",
  emptyText: "Explore the studio collection.",
  checkoutLabel: "Continue to checkout",
};

const BAG_FIELDS: ThemeFieldDefinition[] = [
  text("secureLabel", "Line under the checkout button", "Secure checkout"),
  text("chooseDeliveryText", "Before a delivery option is chosen", "Choose delivery to see your total."),
  text("chooseDeliveryButton", "Checkout button before delivery is chosen", "Choose a delivery option"),
];

/** Shop kit product page words the REPVALE product page has no place for. */
const UNSHOWN_PRODUCT_WORDS = ["homeLabel", "quantityLabel", "skuLabel", "categoriesLabel", "newBadgeLabel", "relatedLinkLabel"];

function adapt(section: ThemeSectionDefinition): ThemeSectionDefinition {
  const empty = EMPTY_BY_DEFAULT[section.id] ?? [];
  return {
    ...section,
    fields: [
      ...section.fields
        .filter((f) => section.type !== "product_page" || !UNSHOWN_PRODUCT_WORDS.includes(f.key))
        .map((f) => {
        if (section.id === "split_hero" && f.key === "panels") return heroPanels(f);
        if (section.id === "collection_grid" && f.key === "tiles") return categoryTiles(f);
        if (section.id === "collection_grid" && f.key === "columns") return { ...f, defaultValue: "2" };
        // The sample announcement is a campaign line: a live website shows a plain one.
        if (section.id === "announcement_bar" && f.key === "text") return { ...f, liveValue: "Explore the collection" };
        if ((section.type === "size_guide" && (f.key === "rows" || f.key === "fitNotes")) || (section.type === "product_specs" && f.key === "rows"))
          return productSample(f);
        if (section.type === "product_page" && f.key === "relatedHeading") return { ...f, defaultValue: "Complete the look" };
        if (section.type === "product_page" && f.key === "deliveryLines")
          return { ...f, isDemo: true, isSample: true, defaultValue: [{ text: "Delivery choices and prices are shown in your bag." }, { text: "Returns are accepted within 30 days, unworn and with tags." }] };
        if (section.id === "cart_words" && f.key in BAG_WORDS) return { ...f, defaultValue: BAG_WORDS[f.key] };
        const live = SAMPLE_HEADINGS[section.id]?.[f.key];
        if (live) return { ...f, isDemo: true, isSample: true, liveValue: live };
        return empty.includes(f.key) ? { ...f, defaultValue: "" } : f;
      }),
      ...(EXTRA_FIELDS[section.id] ?? []),
      ...(section.id === "footer" ? FOOTER_FIELDS : []),
      ...(section.type === "product_page" ? PRODUCT_FIELDS : []),
      ...(section.type === "size_guide" ? SIZE_GUIDE_FIELDS : []),
      ...(section.id === "cart_words" ? BAG_FIELDS : []),
    ],
    // The email sign-up is the owner's choice: hidden until they turn it on.
    ...(section.id === "newsletter" ? { defaultEnabled: false } : {}),
  };
}

/** Latest posts, on plans with the blog. Field names follow the website themes' section. */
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
    text("title", "Heading", "Latest posts"),
    text("linkLabel", "Link to all posts (empty hides it)", ""),
    {
      key: "order",
      label: "Which posts to show",
      type: "select",
      defaultValue: "newest",
      options: [
        { value: "newest", label: "Newest first (automatic)" },
        { value: "chosen", label: "Choose posts" },
      ],
      hint: "Newest first always shows your latest published posts. Write them in Blog; drafts and scheduled posts never show.",
    },
    { key: "limit", label: "How many posts to show", type: "number", defaultValue: 3, min: 1, max: 12 },
    { key: "chosen", label: "Posts to show, in order", type: "post_multi", defaultValue: [] },
  ],
};

const linkList = (key: string, label: string, rows: Array<{ label: string; link: string; sample?: boolean }>): ThemeFieldDefinition => ({
  key,
  label,
  type: "repeater",
  maxItems: 8,
  itemFields: [
    // Sample words only: a live website drops the row until the owner writes their own.
    sample(text("label", "Link word", "")),
    link("link", "Link", ""),
  ],
  isDemo: true,
  isSample: true,
  defaultValue: rows.map(({ label: word, link: href }) => ({ label: word, link: href })),
});

/** Fields of the footer on top of the kit's. */
const FOOTER_FIELDS: ThemeFieldDefinition[] = [
  text("shopHeading", "Shop links heading", "Shop"),
  linkList("shopLinks", "Shop links", [
    { label: "Shop all", link: "/collections/all" },
    { label: "New in", link: "/collections/all" },
    { label: "Sale", link: "/collections/all" },
  ]),
  linkList("helpLinks", "Help links (empty shows your footer menu)", [
    { label: "Delivery & returns", link: "/delivery-returns" },
    { label: "Size guide", link: "/size-guide" },
    { label: "Contact", link: "/contact" },
  ]),
  text("aboutHeading", "About links heading", "About"),
  linkList("aboutLinks", "About links", [
    { label: "Our story", link: "/about" },
    { label: "Journal", link: "/blog" },
  ]),
  { key: "showPayments", label: "Show the card and wallet icons (once payments are connected)", type: "boolean", defaultValue: true },
  text("paymentsLabel", "Payment icons (read aloud)", "Card and wallet payments"),
];

// "display": this design sets its headings in capitals, which the "editorial" preset would undo.
/** Words and colour dots on product cards and in the quick add window. */
const productCards: ThemeSectionDefinition = {
  id: "product_cards",
  type: "product_cards",
  label: "Product cards",
  description: "Badges, quick add words and colour dots on product photos",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    text("newLabel", "New badge", "New"),
    text("saleLabel", "Sale badge", "Sale"),
    text("quickAddLabel", "Quick add button (read aloud)", "Quick add"),
    text("chooseLabel", "Button before the options are chosen", "Choose your options"),
    text("viewLabel", "Link to the product page", "View product"),
    {
      key: "swatches",
      label: "Colour dots",
      type: "repeater",
      itemFields: [text("name", "Colour name, as on the product", ""), text("colour", "Colour code, such as #9aa592", "")],
      defaultValue: [],
      maxItems: 40,
      hint: "Common colour names already have a dot. Add your own colour names here.",
    },
  ],
};

/** Words of the collection and search pages: heading, filters, sorting. */
const collectionPage: ThemeSectionDefinition = {
  id: "collection_page",
  type: "collection_page",
  label: "Collection page",
  description: "Heading, filters and sorting on the collection and search pages",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    text("eyebrow", "Small line above the heading", "Shop"),
    sample(text("title", "Heading of the whole collection", "The studio collection"), "Shop all"),
    sample({ key: "intro", label: "Short line under the heading", type: "textarea", defaultValue: "Ribbed staples and warm-up layers." }),
    text("filtersLabel", "Filters button (phones)", "Filters"),
    text("categoryLabel", "Category filter", "Category"),
    text("sizeLabel", "Size filter", "Size"),
    text("colourLabel", "Colour filter", "Colour"),
    text("sortLabel", "Sort control", "Sort"),
    text("sortFeaturedLabel", "Sort: your own order", "Featured"),
    text("sortNewestLabel", "Sort: newest", "Newest"),
    text("sortLowLabel", "Sort: cheapest first", "Price: low to high"),
    text("sortHighLabel", "Sort: dearest first", "Price: high to low"),
    text("countOne", "One product found ({count})", "{count} product"),
    text("countMany", "Several products found ({count})", "{count} products"),
    text("emptyText", "Nothing matches", "No products match these filters."),
    text("clearLabel", "Clear filters link", "Clear filters"),
    text("searchTitle", "Search heading", "Search results"),
    text("searchEmptyText", "Search finds nothing", "No products match your search."),
    text("searchClearLabel", "Clear search button", "Clear search"),
  ],
};

/** Words of the journal (the blog) and its posts. */
const journalPage: ThemeSectionDefinition = {
  id: "journal_page",
  type: "journal_page",
  label: "Journal page",
  description: "Heading and reading options of your blog, on plans with the blog",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    text("eyebrow", "Small line above the heading", "Journal"),
    sample(text("title", "Heading", "The studio journal"), "News and guides"),
    sample({ key: "intro", label: "Short line under the heading", type: "textarea", defaultValue: "Fit, fabric and what to wear in the studio." }),
    text("listHeading", "Heading above the posts", "From the journal"),
    { key: "showByline", label: "Show the author and reading time on posts", type: "boolean", defaultValue: false },
    { key: "showShare", label: "Show share links on posts", type: "boolean", defaultValue: false },
  ],
};

/** The small line above the heading of picture-and-text pages, such as Our story. */
const storyPage: ThemeSectionDefinition = {
  id: "story_page",
  type: "story_page",
  label: "Story pages",
  description: "Pages with a picture next to text, such as Our story",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [sample(text("eyebrow", "Small line above the heading (empty hides it)", "Our story"))],
};

/** Words of the contact form. */
const contactWords: ThemeSectionDefinition = {
  id: "contact_words",
  type: "contact_words",
  label: "Contact form",
  description: "Labels and messages of the contact form on your pages",
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields: [
    text("intro", "Line under the heading (used when the page has none)", "Questions about an item or an order? Send us a message."),
    text("nameLabel", "Name", "Name"),
    text("namePlaceholder", "Name box hint", "Your name"),
    text("emailLabel", "Email", "Email address"),
    text("emailPlaceholder", "Email box hint", "you@example.com"),
    { key: "showOrder", label: "Ask for an order number", type: "boolean", defaultValue: true },
    text("orderLabel", "Order number", "Order number (optional)"),
    text("orderPlaceholder", "Order number box hint", "Order number"),
    text("needPlaceholder", "Choice box before a choice is made", "Choose one"),
    text("messageLabel", "Message", "Message"),
    text("messagePlaceholder", "Message box hint", "How can we help?"),
    text("sendLabel", "Send button", "Send message"),
    text("sentText", "After sending", "Thanks, your message has been sent."),
    text("errorText", "Sending failed", "Your message could not be sent. Please try again."),
    text("trapLabel", "Hidden spam trap (never seen)", "Leave this field empty"),
  ],
};

const kit: ThemeDefinition = {
  ...base,
  supportsWishlist: true,
  typography: "display",
  // The editorial pair sits between the product row and the category tiles, the posts after them.
  editableSections: [
    ...base.editableSections.map(adapt).flatMap((s) => {
      if (s.id === "product_slider") return [s, editorialPair];
      if (s.id === "collection_grid") return [s, latestPosts];
      return [s];
    }),
    productCards,
    collectionPage,
    journalPage,
    storyPage,
    contactWords,
  ],
};

/** The product page's own defaults, so its wording is the same before and after the settings are read. */
const productPageDefaults = Object.fromEntries(
  kit.editableSections!.filter((s) => s.type === "product_page").flatMap((s) => s.fields.map((f) => [f.key, f.defaultValue]))
);

export const theme: ThemeDefinition = { ...kit, productPage: productPageDefaults as ThemeDefinition["productPage"] };
export const repvaleTheme = theme;
export default theme;
