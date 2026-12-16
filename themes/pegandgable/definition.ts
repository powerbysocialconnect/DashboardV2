/**
 * Peg & Gable: the home and DIY shop theme (paper, ink and brass), built on the shop kit.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/pegandgable";

const room = (name: string, photo: string) => ({
  image: `${IMG}/${photo}.webp`,
  title: name,
  text: "",
  buttonLabel: "",
  link: "/collections/all",
});

const spec = (category: string, label: string, value: string) => ({ label, value, category });

const base = createShopKitTheme({
  code: "pegandgable",
  name: "Peg & Gable",
  tokens: {
    background: "#f4f0e6",
    surface: "#e8dfcf",
    text: "#253229",
    muted: "#55604f",
    accent: "#c6955a",
    accentText: "#253229",
    border: "#beb19e",
    headingFont: "Bricolage Grotesque",
    bodyFont: "DM Sans",
    labelFont: "IBM Plex Mono",
    radius: 2,
    buttonStyle: "solid",
  },
  content: {
    announcement: "Paint, tools and fittings for home projects",
    logoText: "Peg & Gable",
    heroPanels: [],
    slider: { eyebrow: "Shop the project", heading: "The hallway edit", linkLabel: "" },
    collections: {
      eyebrow: "",
      heading: "Shop by room",
      tiles: [room("Hallway", "hallway"), room("Kitchen", "kitchen"), room("Living", "living"), room("Garden", "garden"), room("Tools", "tools")],
    },
    menuPanels: [],
    sizeGuide: { columns: "Size, Details", rows: [], fitHeading: "Good to know", fitNotes: "" },
    specs: {
      heading: "Product details",
      rows: [
        spec("Double Coat Hook", "Dimensions & finish", "80 × 40 × 46 mm. Choose aged brass or matte black."),
        spec("Double Coat Hook", "Fittings", "Supplied with matching screws. Choose wall plugs that suit your wall."),
        spec("Pine No. 04 Paint", "Size, finish & coverage", "1 or 2.5 litres · Eggshell · Up to 10 m² per litre per coat."),
        spec("Pine No. 04 Paint", "Surface", "Prepared interior wood: clean, dry and lightly sanded. Prime bare timber first."),
        spec("Solid Oak Peg Rail", "Size & material", "600 × 70 × 75 mm. Solid oak with an oil finish."),
        spec("Solid Oak Peg Rail", "Fittings", "Two brass screws. Choose wall plugs that suit your wall."),
        spec("Canvas Tool Tote", "Size & material", "40 × 18 × 30 cm cotton canvas with six outside pockets."),
        spec("Canvas Tool Tote", "Care", "Spot clean and air dry."),
        spec("Natural Bristle Brush", "Size & material", "50 mm head, natural bristle, beech handle."),
        spec("Natural Bristle Brush", "Care", "Clean after use and hang to dry, bristles down."),
      ],
    },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const area = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "textarea", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });
const image = (key: string, label: string, defaultValue = ""): ThemeFieldDefinition => ({ key, label, type: "image", defaultValue });

/** Sample words and claims: a live website shows `liveValue` (or nothing) until the owner writes their own. */
const sample = (field: ThemeFieldDefinition, liveValue = ""): ThemeFieldDefinition => ({
  ...field,
  isDemo: true,
  isSample: true,
  ...(liveValue ? { liveValue } : {}),
});

/** Generic sample content (room names, photos): a live website shows it too, so the owner has something to edit. */
const shown = ({ isDemo: _demo, liveValue: _live, ...field }: ThemeFieldDefinition): ThemeFieldDefinition => ({
  ...field,
  isSample: true,
});

const block = (id: string, label: string, description: string, fields: ThemeFieldDefinition[]): ThemeSectionDefinition => ({
  id,
  type: id,
  label,
  description,
  supportsToggle: true,
  defaultEnabled: true,
  reorderable: true,
  pages: ["home"],
  fields,
});

/** A block that only holds words used elsewhere. */
const words = (id: string, label: string, description: string, fields: ThemeFieldDefinition[]): ThemeSectionDefinition => ({
  id,
  type: id,
  label,
  description,
  supportsToggle: false,
  defaultEnabled: true,
  reorderable: false,
  fields,
});

const hero = block("split_hero", "Large photo", "A wide photo with a headline card, two buttons and product labels", [
  image("image", "Photo", `${IMG}/finished-entryway.webp`),
  image("mobileImage", "Phone photo (optional)"),
  shown(text("imageAlt", "Photo description (for screen readers)", "A green panelled hallway with brass coat hooks, a canvas tote and an oak bench")),
  sample(text("eyebrow", "Small line above the headline", "The hallway project")),
  sample(text("heading", "Headline", "A better way in."), "Welcome"),
  sample(area("text", "Short text", "The paint, tools and fittings behind a welcoming hallway.")),
  { ...sample(text("buttonLabel", "Button label", "Shop the hallway"), "Shop all"), buttonColour: true },
  link("buttonLink", "Button link", "/#projects"),
  { ...sample(text("secondLabel", "Second button label", "Shop paint")), buttonColour: true },
  link("secondLink", "Second button link", "/collections/all"),
  {
    key: "spotProducts",
    label: "Products labelled on the photo, in order",
    type: "product_multi",
    defaultValue: [],
    hint: "Pick the products you can see in the photo, then set where each label sits.",
  },
  {
    key: "spots",
    label: "Where each label sits (percent across and down)",
    type: "repeater",
    maxItems: 4,
    itemFields: [
      text("x", "Across, computers", "50"),
      text("y", "Down, computers", "50"),
      text("phoneX", "Across, phones", "50"),
      text("phoneY", "Down, phones", "50"),
    ],
    defaultValue: [
      { x: "71.4", y: "25", phoneX: "67.2", phoneY: "16.4" },
      { x: "65.1", y: "40.8", phoneX: "60.6", phoneY: "35.8" },
    ],
  },
]);

const trustBar = block("trust_bar", "Promise strip", "Short points under the large photo, such as delivery and returns", [
  {
    key: "items",
    label: "Points",
    type: "repeater",
    maxItems: 4,
    itemFields: [
      {
        key: "icon",
        label: "Icon",
        type: "select",
        defaultValue: "delivery",
        options: [
          { label: "Delivery van", value: "delivery" },
          { label: "Returns arrow", value: "returns" },
          { label: "Colour samples", value: "samples" },
          { label: "Headphones", value: "support" },
          { label: "None", value: "none" },
        ],
      },
      sample(text("text", "Words", "")),
    ],
    isDemo: true,
    isSample: true,
    defaultValue: [
      { icon: "delivery", text: "Free delivery on larger orders" },
      { icon: "returns", text: "30-day returns" },
      { icon: "samples", text: "Colour-match samples" },
      { icon: "support", text: "UK support" },
    ],
  },
]);

const materials = block("materials", "Materials", "Two or three large photos, each with a title and a link", [
  text("heading", "Heading", "Materials with a purpose"),
  {
    key: "tiles",
    label: "Tiles",
    type: "repeater",
    maxItems: 4,
    itemFields: [
      image("image", "Photo"),
      text("imageAlt", "Photo description (for screen readers)", ""),
      text("title", "Title", ""),
      text("linkLabel", "Link label", ""),
      link("link", "Link", ""),
    ],
    isSample: true,
    defaultValue: [
      {
        image: `${IMG}/paint-and-hardware.webp`,
        imageAlt: "Green paint, brass fittings and a brush on a wooden bench",
        title: "Colour, grain and finish",
        linkLabel: "Shop paint & finishes",
        link: "/collections/all",
      },
      {
        image: `${IMG}/peg-rail-project.webp`,
        imageAlt: "An oak peg rail holding a bag and a coat",
        title: "Hooks for daily use",
        linkLabel: "Shop hooks & rails",
        link: "/collections/all",
      },
    ],
  },
]);

const homeReviews = block("home_reviews", "Customer quotes", "What customers have said. The sample quotes show in previews only.", [
  text("heading", "Heading", "Customer reviews"),
  text("countLabel", "Count of the sample reviews ({count})", "{count} sample reviews"),
  text("ratedLabel", "Rating, read aloud ({average})", "Rated {average} out of 5"),
  {
    key: "rows",
    label: "Quotes (only words a real customer gave you)",
    type: "repeater",
    maxItems: 6,
    itemFields: [sample(area("text", "Quote", "")), sample(text("name", "Name and town", "")), text("rating", "Stars out of 5", "5")],
    isDemo: true,
    isSample: true,
    defaultValue: [
      { text: "The hooks feel solid and look good against our green panelling.", name: "Jo L. · York", rating: "5" },
      { text: "The paint sample helped us choose in daylight. The colour is just right.", name: "Amir S. · Bristol", rating: "5" },
      { text: "The rail is well made. I used my own fixings for our wall.", name: "Nell R. · Norwich", rating: "4" },
    ],
  },
]);

/** Latest posts, on plans with the blog. Field names follow the website themes' section. */
const latestPosts = block("latest_posts", "Latest posts", "Your newest blog posts, on plans with the blog", [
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
]);

const productCards = words("product_cards", "Product cards", "Badges, add to cart words and colour dots on product photos", [
  text("newLabel", "New badge", "New"),
  text("saleLabel", "Sale badge", "Sale"),
  text("quickAddLabel", "Add button (read aloud)", "Quick add"),
  text("chooseLabel", "Button before the options are chosen", "Choose your options"),
  text("viewLabel", "Link to the product page", "View product"),
  {
    key: "swatches",
    label: "Colour dots",
    type: "repeater",
    itemFields: [text("name", "Colour or finish name, as on the product", ""), text("colour", "Colour code", "")],
    defaultValue: [],
    maxItems: 40,
    hint: "Common colour names already have a dot. Add your own colour and finish names here.",
  },
]);

const collectionPage = words("collection_page", "Collection page", "Heading, filters and sorting on the collection and search pages", [
  text("eyebrow", "Small line above the heading", ""),
  text("title", "Heading of the whole collection", "Shop all"),
  sample(area("intro", "Short line under the heading", "Paint, tools and fittings for your next project.")),
  text("filtersLabel", "Filters button (phones)", "Filters"),
  text("categoryLabel", "Category filter", "Category"),
  text("sizeLabel", "Size filter", "Size"),
  text("colourLabel", "Finish filter", "Finish"),
  text("sortLabel", "Sort control", "Sort"),
  text("allLabel", "Filter choice that shows everything", "All"),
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
]);

const journalPage = words("journal_page", "Blog page", "Heading and reading options of your blog, on plans with the blog", [
  text("eyebrow", "Small line above the heading", ""),
  sample(text("title", "Heading", "From the blog"), "Blog"),
  sample(area("intro", "Short line under the heading", "Small projects, material notes and care guides.")),
  text("listHeading", "Heading above the posts", ""),
  { key: "showByline", label: "Show the author and reading time on posts", type: "boolean", defaultValue: false },
  { key: "showShare", label: "Show share links on posts", type: "boolean", defaultValue: false },
]);

const storyPage = words("story_page", "Story pages", "Pages with a picture next to text, such as Our story", [
  sample(text("eyebrow", "Small line above the heading (empty hides it)", "Our story")),
]);

const contactWords = words("contact_words", "Contact form", "Labels and messages of the contact form on your pages", [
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
]);

// Sample rows go from a live website only while both the word and the link are untouched.
// The Explore links point at real pages, so they are not sample words at all.
const linkList = (key: string, label: string, rows: Array<{ label: string; link: string }>, demo = true): ThemeFieldDefinition => ({
  key,
  label,
  type: "repeater",
  maxItems: 8,
  itemFields: [text("label", "Link word", ""), link("link", "Link", "")],
  ...(demo ? { isDemo: true, isSample: true } : {}),
  defaultValue: rows,
});

const FOOTER_FIELDS: ThemeFieldDefinition[] = [
  text("shopHeading", "Shop links heading", "Shop"),
  linkList("shopLinks", "Shop links", [
    { label: "Paint & finishes", link: "/collections/all" },
    { label: "Tools & fittings", link: "/collections/all" },
    { label: "Homeware", link: "/collections/all" },
  ]),
  text("aboutHeading", "Explore links heading", "Explore"),
  linkList("aboutLinks", "Explore links", [
    { label: "Our story", link: "/about" },
    { label: "Blog", link: "/blog" },
    { label: "Contact", link: "/contact" },
  ], false),
  linkList("helpLinks", "Help links (empty shows your footer menu)", [
    { label: "Delivery", link: "/help" },
    { label: "Returns", link: "/help" },
    { label: "Privacy", link: "/help" },
  ]),
  sample(text("hours", "Opening hours", "Mon–Fri · 9 am–5 pm")),
  { key: "showPayments", label: "Show the card and wallet icons (once payments are connected)", type: "boolean", defaultValue: true },
  text("paymentsLabel", "Payment icons (read aloud)", "Card and wallet payments"),
];

const FOOTER_SAMPLES: Record<string, string> = {
  brandDescription: "Practical things to finish the rooms you live in.",
  email: "hello@pegandgable.example",
  phone: "01632 960 351",
  address: "14 Timber Lane, Alderwick",
};

const FOOTER_WORDS: Record<string, string> = { linksHeading: "Help", contactHeading: "Get in touch" };

/** Words and sample content of the product page, on top of the kit's. */
const PRODUCT_FIELDS: ThemeFieldDefinition[] = [
  text("chooseOptionLabel", "Above an option not yet picked ({option})", "Choose {option}"),
  text("selectOptionLabel", "Add button before an option is picked ({option})", "Select a {option}"),
  sample(text("photoNames", "Photo names, in order, separated by commas", "")),
  text("deliveryHeading", "Delivery and returns heading", "Delivery & returns"),
  text("reviewsHeading", "Reviews heading", "Customer reviews"),
  text("reviewCountOne", "One review ({count})", "{count} review"),
  text("reviewCountMany", "Several reviews ({count})", "{count} reviews"),
  text("ratedLabel", "Rating, read aloud ({average})", "Rated {average} out of 5"),
  { key: "showRelated", label: "Show more products under the reviews", type: "boolean", defaultValue: false },
  { key: "lookProducts", label: "Products shown there (empty picks them for you)", type: "product_multi", defaultValue: [] },
];

/** Shop kit product page words this product page has no place for. */
const UNSHOWN_PRODUCT_WORDS = ["homeLabel", "quantityLabel", "skuLabel", "categoriesLabel", "newBadgeLabel", "relatedLinkLabel"];

const BAG_WORDS: Record<string, string> = {
  title: "Your cart",
  emptyTitle: "Your cart is empty.",
  emptyText: "Start with the hallway edit.",
  checkoutLabel: "Continue to checkout",
};

const BAG_FIELDS: ThemeFieldDefinition[] = [
  text("secureLabel", "Line under the checkout button", "Secure checkout"),
  text("chooseDeliveryText", "Before a delivery option is chosen", "Choose delivery to see your total."),
  text("chooseDeliveryButton", "Checkout button before delivery is chosen", "Choose a delivery option"),
];

const NEWSLETTER_WORDS: Record<string, string> = {
  heading: "Notes from the shop",
  subheading: "New arrivals and practical tips, by email.",
  buttonLabel: "Join",
  placeholder: "Email address",
};

const withDefaults = (fields: ThemeFieldDefinition[], values: Record<string, string>): ThemeFieldDefinition[] =>
  fields.map((f) => (f.key in values ? { ...f, defaultValue: values[f.key] } : f));

function adapt(section: ThemeSectionDefinition): ThemeSectionDefinition {
  switch (section.id) {
    case "header":
      return {
        ...section,
        fields: [
          ...section.fields.map((f) => {
            if (f.key === "ctaLabel" || f.key === "ctaLink") return { ...f, defaultValue: "" };
            if (f.key === "bagLabel") return { ...f, defaultValue: "Cart" };
            return f;
          }),
          { key: "showWishlist", label: "Show wishlist", type: "boolean" as const, defaultValue: true },
          text("accountLabel", "Account link word", "My account"),
          link("accountLink", "Account link (empty hides it)", ""),
        ],
      };
    case "announcement_bar":
      return { ...section, fields: section.fields.map((f) => (f.key === "text" ? { ...f, liveValue: "Explore the shop" } : f)) };
    case "product_slider":
      return {
        ...section,
        label: "Project products",
        description: "A small set of products for one project. The Projects link lands here.",
        fields: [
          ...section.fields
            .filter((f) => f.key !== "linkLabel" && f.key !== "link")
            .map((f) => {
              if (f.key === "eyebrow") return sample(f);
              if (f.key === "heading") return sample(f, "New arrivals");
              if (f.key === "limit") return { ...f, defaultValue: 4 };
              return f;
            }),
          sample(area("intro", "Short line under the heading", "Brass fittings, a pine-green finish and the tools to get it on the wall.")),
        ],
      };
    case "collection_grid":
      return {
        ...section,
        label: "Shop by room",
        description: "Room or category tiles with a photo, a name and a link",
        // A room tile is a photo, a name and a line: it has no link words.
        fields: section.fields
          .filter((f) => f.key === "heading" || f.key === "tiles")
          .map((f) => (f.key === "tiles" ? { ...shown(f), itemFields: f.itemFields?.filter((i) => i.key !== "linkLabel") } : f)),
      };
    case "newsletter":
      return { ...section, fields: withDefaults(section.fields, NEWSLETTER_WORDS) };
    case "product_page":
      return {
        ...section,
        fields: [
          ...section.fields
            .filter((f) => !UNSHOWN_PRODUCT_WORDS.includes(f.key))
            .map((f) => {
              if (f.key === "addToCartLabel") return { ...f, label: "Add to cart button", defaultValue: "Add to cart" };
              if (f.key === "relatedHeading") return { ...f, defaultValue: "Goes well with" };
              if (f.key === "deliveryLines")
                return {
                  ...f,
                  isDemo: true,
                  isSample: true,
                  itemFields: [sample(text("text", "Line", ""))],
                  defaultValue: [{ text: "Sample policy: delivery choices and prices are shown in your cart. Returns within 30 days." }],
                };
              return f;
            }),
          ...PRODUCT_FIELDS,
        ],
      };
    case "product_specs":
      return {
        ...section,
        label: "Product specs",
        description: "Sizes, finishes, coverage and care, folded under the add button",
        // Each row is its own fold, so there is no heading above them.
        fields: section.fields.filter((f) => f.key !== "heading").map((f) =>
          f.key === "rows"
            ? {
                ...f,
                label: "Specs (sample, replace with your own)",
                isDemo: true,
                isSample: true,
                itemFields: [
                  sample(text("label", "Name", "")),
                  sample(area("value", "Details", "")),
                  text("category", "Only for this product or category (its name; empty shows on all)", ""),
                ],
              }
            : f
        ),
      };
    case "cart_words":
      return { ...section, fields: [...withDefaults(section.fields, BAG_WORDS), ...BAG_FIELDS] };
    case "footer":
      return {
        ...section,
        fields: [
          ...section.fields.map((f) => {
            if (f.key in FOOTER_SAMPLES) return sample({ ...f, defaultValue: FOOTER_SAMPLES[f.key] });
            if (f.key in FOOTER_WORDS) return { ...f, defaultValue: FOOTER_WORDS[f.key] };
            return f;
          }),
          ...FOOTER_FIELDS,
        ],
      };
    default:
      return section;
  }
}

const adapted = new Map(base.editableSections.map((s) => [s.id, adapt(s)]));
/** The Home page in the design's order; everything else follows as the kit lists it. */
const HOME = ["split_hero", "trust_bar", "product_slider", "collection_grid", "materials", "home_reviews", "newsletter", "latest_posts"];
const TOP = ["announcement_bar", "header"];
const own = new Map([hero, trustBar, materials, homeReviews, latestPosts].map((s) => [s.id, s]));

const kit: ThemeDefinition = {
  ...base,
  typography: "display",
  supportsWishlist: true,
  editableSections: [
    ...TOP.map((id) => adapted.get(id)!),
    ...HOME.map((id) => own.get(id) ?? adapted.get(id)!),
    ...[...adapted.values()].filter((s) => !HOME.includes(s.id) && !TOP.includes(s.id)),
    productCards,
    collectionPage,
    journalPage,
    storyPage,
    contactWords,
  ],
};

/** The product page's own defaults, so its wording is the same before and after the settings are read. */
const productPageDefaults = Object.fromEntries(
  kit.editableSections.filter((s) => s.type === "product_page").flatMap((s) => s.fields.map((f) => [f.key, f.defaultValue]))
);

export const theme: ThemeDefinition = { ...kit, productPage: productPageDefaults as ThemeDefinition["productPage"] };
export const pegandgableTheme = theme;
export default theme;
