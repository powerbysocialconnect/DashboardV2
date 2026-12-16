/**
 * Lucintric: the activewear shop theme (white, ink, serif display), built on the shop kit.
 * This file must stay plain data: the registry generator evaluates it.
 */
import { createShopKitTheme } from "@/lib/themes/shopKit";
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "@/lib/themes/types";

const IMG = "/themes/lucintric";

const base = createShopKitTheme({
  code: "lucintric",
  name: "Lucintric",
  // Hidden from production until it has been reviewed.
  draft: true,
  tokens: {
    background: "#ffffff",
    surface: "#faf9f7",
    text: "#0d0d0d",
    muted: "#525252",
    accent: "#0d0d0d",
    accentText: "#ffffff",
    border: "#e5e5e5",
    headingFont: "Instrument Serif",
    bodyFont: "Inter",
    labelFont: "Inter",
    radius: 0,
    buttonStyle: "solid",
  },
  content: {
    announcement: "",
    logoText: "LUCINTRIC",
    heroPanels: [],
    slider: { eyebrow: "", heading: "Shop the Range", linkLabel: "View all" },
    collections: { eyebrow: "", heading: "", tiles: [] },
    menuPanels: [],
    sizeGuide: {
      columns: "Size, Bust, Waist, Hips",
      rows: [
        { size: "XXS", values: "74–78, 56–60, 82–86" },
        { size: "XS", values: "79–83, 61–65, 87–91" },
        { size: "S", values: "84–88, 66–70, 92–96" },
        { size: "M", values: "89–93, 71–75, 97–101" },
        { size: "L", values: "94–99, 76–81, 102–107" },
        { size: "XL", values: "100–106, 82–88, 108–114" },
      ],
      fitHeading: "Fit notes",
      fitNotes: "Close fit. Between sizes? Compare your measurements with the size guide.",
    },
    specs: { heading: "Fabric & care", rows: [] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const area = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "textarea", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });
const image = (key: string, label: string, defaultValue = ""): ThemeFieldDefinition => ({ key, label, type: "image", defaultValue });

/** Sample words or facts: a live shop shows `liveValue` (nothing by default) until the owner changes them. */
const sample = (field: ThemeFieldDefinition, liveValue = ""): ThemeFieldDefinition => ({
  ...field,
  isDemo: true,
  isSample: true,
  ...(liveValue ? { liveValue } : {}),
});
/** Generic sample content a live shop shows too (photos, descriptions, size table). */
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
  { label: "Right", value: "80% top" },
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

const block = { supportsToggle: true, reorderable: true };

const announcement = section(
  "announcement_bar",
  "Announcement bar",
  "Short messages above the header, on every page and on the bag",
  [
    sample(text("message", "First message", "International shipping available"), "Explore the collection"),
    sample(text("secondMessage", "Second message (hidden on phones)", "Delivery options at checkout")),
    sample(text("linkLabel", "Link words", "Contact customer care"), "Contact us"),
    link("linkUrl", "Link (empty hides it)", "/contact"),
  ],
  { supportsToggle: true }
);

const hero = section(
  "lucintric_hero",
  "Hero",
  "Large photo with a headline and one button",
  [
    shown(image("image", "Photo", `${IMG}/hero.webp`)),
    image("mobileImage", "Phone photo (optional)"),
    shown(text("imageAlt", "Photo description (for screen readers)", "Two women in activewear standing against a concrete wall")),
    focus("focus", "Keep in view on a computer", "center top"),
    focus("mobileFocus", "Keep in view on a phone", "80% top"),
    sample(area("heading", "Headline", "Made to move."), "New collection"),
    sample(text("text", "Line under the headline", "Studio essentials for the way you train.")),
    sample(text("buttonLabel", "Button words", "Shop now"), "Shop all"),
    link("link", "Button link", "/collections/all"),
  ],
  block
);

const story = section(
  "brand_story",
  "Photo and story",
  "A framed photo beside a short story and a link",
  [
    shown(image("image", "Photo", `${IMG}/editorial.webp`)),
    shown(text("imageAlt", "Photo description (for screen readers)", "Two women in studio layers walking down a stone hall")),
    focus("focus", "Keep in view", "center top"),
    sample(text("heading", "Heading", "Activewear redefined"), "About us"),
    sample(area("text", "Words", "Clean lines, considered fits and soft fabrics you’ll reach for from the first set to the last stretch.")),
    sample(text("linkLabel", "Button words", "About Lucintric"), "About us"),
    link("link", "Button link", "/about"),
  ],
  block
);

const productCards = section("product_cards", "Product cards", "Quick add words and colour dots", [
  text("saleLabel", "Sale badge", "Sale"),
  text("quickAddLabel", "Quick add button", "Quick add"),
  text("chooseLabel", "Button before the options are chosen", "Choose your options"),
  text("viewLabel", "Link to the product page", "View product"),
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

const collectionPage = section("collection_page", "Shop page", "Heading, category buttons and sorting", [
  text("homeLabel", "Breadcrumb: home", "Home"),
  text("shopLabel", "Breadcrumb: shop", "Shop"),
  text("title", "Heading of the whole catalogue", "Shop all"),
  text("countOne", "One product ({count})", "{count} item"),
  text("countMany", "Several products ({count})", "{count} items"),
  { key: "showFilters", label: "Show the category buttons", type: "boolean", defaultValue: true },
  text("allLabel", "Button for every category", "All"),
  text("sortLabel", "Sort control", "Sort by"),
  text("sortFeaturedLabel", "Sort: your own order", "Featured"),
  text("sortNewestLabel", "Sort: newest", "Newest"),
  text("sortLowLabel", "Sort: cheapest first", "Price: low to high"),
  text("sortHighLabel", "Sort: dearest first", "Price: high to low"),
  text("emptyText", "Nothing to show", "No products match these filters."),
]);

const contactPage = section("contact_words", "Contact page", "Form words and the customer care card", [
  text("homeLabel", "Breadcrumb: home", "Home"),
  text("crumbLabel", "Breadcrumb: this page", "Contact"),
  sample(text("title", "Heading (used when the page has none)", "Get in touch."), "Contact"),
  sample(area("intro", "Line under the heading (used when the page has none)", "Questions about an order, fit or fabric? Send a note to our customer care team."), "Questions about an order, fit or fabric? Send us a message."),
  text("nameLabel", "Name", "Name"),
  text("emailLabel", "Email", "Email"),
  { key: "showOrder", label: "Ask for an order number", type: "boolean", defaultValue: true },
  text("orderLabel", "Order number", "Order number"),
  text("optionalLabel", "Word for an optional box", "optional"),
  text("needPlaceholder", "Choice box before a choice is made", "Choose one"),
  text("messageLabel", "Message", "Message"),
  text("sendLabel", "Send button", "Send message"),
  text("sentText", "After sending", "Thanks, your message has been sent."),
  text("errorText", "Sending failed", "Your message could not be sent. Please try again."),
  text("trapLabel", "Hidden spam trap (never seen)", "Leave this field empty"),
  shown(image("cardImage", "Card photo", `${IMG}/contact-studio.webp`)),
  shown(text("cardImageAlt", "Card photo description", "Folded sweatshirts beside a steel water bottle")),
  text("cardHeading", "Card heading", "Customer care"),
  sample(text("careEmail", "Customer care email", "care@lucintric.example")),
  sample(text("careHours", "Opening hours", "Monday to Friday, 9 am–5 pm UK time")),
  sample(text("careLocation", "Location", "London, United Kingdom")),
  text("deliveryLabel", "Delivery link words", "Delivery"),
  link("deliveryLink", "Delivery page (empty hides the link)", "/delivery"),
  text("returnsLabel", "Returns link words", "Returns"),
  link("returnsLink", "Returns page (empty hides the link)", "/returns"),
]);

/** The bag drawer and the bag page. */
const BAG_FIELDS: ThemeFieldDefinition[] = [
  text("homeLabel", "Breadcrumb: home", "Home"),
  text("shopLabel", "Breadcrumb: shop", "Shop"),
  text("itemsOne", "One item ({count})", "{count} item"),
  text("itemsMany", "Several items ({count})", "{count} items"),
  text("bagTabLabel", "Bag tab (read aloud)", "Your bag"),
  text("wishlistTabLabel", "Saved items tab (read aloud)", "Saved items"),
  text("deliveryInfoLabel", "Delivery information row", "Delivery information"),
  sample(area("deliveryInfoText", "Delivery information, shown when the row is opened", "Delivery choices and prices are shown before you pay."), "Delivery choices and prices are shown before you pay."),
  text("reserveNote", "Note about reserving (empty hides it)", "Bag items are not reserved until checkout."),
  text("newTag", "Tag on a new item", "New"),
  sample(text("exampleRemaining", "Free delivery line in previews ({amount})", "Add {amount} to unlock free UK standard delivery in this example.")),
  sample(text("exampleUnlocked", "Free delivery reached, previews: drawer", "Your bag qualifies for free UK standard delivery in this example.")),
  sample(text("exampleOrderUnlocked", "Free delivery reached, previews: bag page", "Your order qualifies for free UK standard delivery in this example.")),
  text("upsellAddLabel", "Add button on the extra items", "Add"),
  sample(text("giftCardNote", "Line under the discount box (empty hides it)", "Gift cards can be applied at checkout.")),
  text("viewBagLabel", "Link to the bag page", "View full bag"),
  text("summaryHeading", "Order summary heading", "Order summary"),
  text("deliveryRowLabel", "Delivery row", "Standard delivery"),
  text("freeLabel", "Free delivery word", "Free"),
  sample(text("exampleFree", "Free delivery in previews", "Free · example")),
  text("estimatedLabel", "Total on the bag page", "Estimated total"),
  text("calculatingLabel", "While delivery is being worked out", "Calculating..."),
  text("chooseDeliveryText", "Before a delivery option is chosen", "Choose delivery to see your total."),
  text("chooseDeliveryButton", "Checkout button before delivery is chosen", "Choose a delivery option"),
];

const BAG_WORDS: Record<string, string> = {
  emptyText: "Add something you like and it shows here.",
  continueLabel: "Continue shopping",
  checkoutLabel: "Checkout securely",
  discountPlaceholder: "Enter code",
  totalLabel: "Total",
};

/** Words and sample content of the product page, on top of the kit's. */
const PRODUCT_FIELDS: ThemeFieldDefinition[] = [
  text("colourName", "Heading above colours not in a named group", "Colour"),
  {
    key: "colourGroups",
    label: "Named colour groups",
    type: "repeater",
    maxItems: 6,
    itemFields: [
      { ...text("label", "Group name", ""), isDemo: true, isSample: true },
      { ...text("colours", "Colour names in this group, separated by commas", ""), isDemo: true, isSample: true },
    ],
    isDemo: true,
    isSample: true,
    defaultValue: [
      { label: "Limited Edition", colours: "Slate, Clay, Deep olive" },
      { label: "Core", colours: "Black, Chalk" },
    ],
    hint: "Colours from your product that match a name here sit under that heading.",
  },
  text("taglineTemplate", "Line under the name ({tagline}, {colour})", "{tagline} in {colour}"),
  text("sizeName", "Heading above sizes", "Size"),
  sample(text("photoNames", "Photo names on phones, in photo order, separated by commas", "Front, Side, Back, Strap")),
  sample(text("modelNote", "Line under the sizes", "Model is 175 cm and wears size S.")),
  text("readMoreLabel", "Show the whole description", "Read more"),
  text("readLessLabel", "Shorten the description", "Read less"),
  text("detailsHeading", "Details heading", "Product details"),
  text("deliveryHeading", "Delivery heading", "Delivery"),
  text("addAllLabel", "Add every item button ({total})", "Add all · {total}"),
  text("reviewsHeading", "Reviews heading", "Customer reviews"),
  text("reviewCountOne", "One review ({count})", "{count} review"),
  text("reviewCountMany", "Several reviews ({count})", "{count} reviews"),
  text("ratedLabel", "Rating, read aloud ({average})", "Rated {average} out of 5"),
  sample(text("sampleRating", "Sample rating (previews only)", "4.8")),
  sample(text("sampleCountLabel", "Sample review count (previews only)", "12 sample reviews")),
  sample(text("sampleNote", "Note under the sample rating (previews only)", "Sample reviews for this design preview.")),
  { key: "lookProducts", label: "Products in Complete the look (empty picks them for you)", type: "product_multi", defaultValue: [] },
];

const SIZE_GUIDE_FIELDS: ThemeFieldDefinition[] = [
  shown(text("intro", "Line above the table (sample, replace with your own)", "Body measurements in centimetres")),
];

/** Kit product page words this design has no place for. */
const UNSHOWN_PRODUCT_WORDS = ["quantityLabel", "skuLabel", "categoriesLabel", "newBadgeLabel", "relatedLinkLabel"];

const linkRows = [
  { label: "Home", link: "/" },
  { label: "About", link: "/about" },
  { label: "Shop", link: "/collections/all" },
  { label: "Contact", link: "/contact" },
];

const HEADER_FIELDS: ThemeFieldDefinition[] = [
  { key: "showWishlist", label: "Show saved items", type: "boolean", defaultValue: true },
];

const FOOTER_FIELDS: ThemeFieldDefinition[] = [
  {
    key: "quickLinks",
    label: "Quick links",
    type: "repeater",
    maxItems: 8,
    itemFields: [{ ...text("label", "Link word", ""), isSample: true }, link("link", "Link", "")],
    isSample: true,
    defaultValue: linkRows,
  },
  { key: "showPayments", label: "Show payment badges (once payments are connected)", type: "boolean", defaultValue: true },
  shown(text("paymentBadges", "Payment badges, separated by commas", "VISA, Mastercard, Apple Pay")),
];

/** Latest posts, on plans with the blog. Field names follow the other themes' section. */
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
      hint: "Newest first always shows your latest published posts. Write them in Blog; drafts and scheduled posts never show.",
    },
    { key: "limit", label: "How many posts to show", type: "number", defaultValue: 3, min: 1, max: 12 },
    { key: "chosen", label: "Posts to show, in order", type: "post_multi", defaultValue: [] },
  ],
};

/** Words of the blog pages. */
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
    text("title", "Heading", "Journal"),
    sample({ key: "intro", label: "Short line under the heading", type: "textarea", defaultValue: "Notes on studio clothing, fit and fabric." }),
    { key: "showByline", label: "Show the author and reading time on posts", type: "boolean", defaultValue: false },
    { key: "showShare", label: "Show share links on posts", type: "boolean", defaultValue: false },
  ],
};

/** The kit's sections this design keeps, with its own words. */
function adapt(s: ThemeSectionDefinition): ThemeSectionDefinition[] {
  if (s.id === "announcement_bar") return [announcement];
  if (s.id === "split_hero") return [hero];
  if (s.id === "collection_grid") return [story];
  if (s.id === "newsletter" || s.id === "product_specs") return [];

  const fields = s.fields
    .filter((f) => s.type !== "product_page" || !UNSHOWN_PRODUCT_WORDS.includes(f.key))
    .filter((f) => s.id !== "header" || !["ctaLabel", "ctaLink", "iconStyle"].includes(f.key))
    .filter((f) => s.id !== "footer" || !["style", "linksHeading", "followHeading", "contactHeading", "email", "phone"].includes(f.key))
    .filter((f) => s.id !== "product_slider" || f.key !== "eyebrow")
    .map((f): ThemeFieldDefinition => {
      if (s.id === "header" && f.key === "menuPanels")
        return {
          ...shown(f),
          // A live shop keeps the sample photo; its caption is a campaign name.
          itemFields: (f.itemFields ?? []).map((item) => (item.key === "linkLabel" ? { ...item, isDemo: true, isSample: true, liveValue: "View all" } : item.key === "imageAlt" ? { ...item, isSample: true } : item)),
          isDemo: true,
          defaultValue: [
            {
              menu: "Shop",
              image: `${IMG}/menu-studio.webp`,
              imageAlt: "Model stretching in a studio top",
              heading: "",
              text: "",
              linkLabel: "The Studio Collection",
              link: "/collections/all",
            },
          ],
        };
      if (s.id === "header" && f.key === "bagLabel") return { ...f, defaultValue: "Bag" };
      if (s.id === "product_slider" && f.key === "heading") return sample(f, "Latest products");
      if (s.id === "product_slider" && f.key === "limit") return { ...f, defaultValue: 5 };
      if (s.id === "footer" && f.key === "brandName") return { ...f, defaultValue: "" };
      if (s.id === "footer" && f.key === "brandDescription")
        return sample({ ...f, defaultValue: "Functional activewear with a studio point of view." });
      if (s.id === "footer" && f.key === "linksHeading") return { ...f, defaultValue: "Quick links" };
      if (s.id === "footer" && f.key === "address") return sample({ ...f, defaultValue: "London, UK" });
      if (s.type === "size_guide" && f.key === "title") return { ...f, defaultValue: "Size guide" };
      if (s.type === "product_page" && f.key === "addToCartLabel") return { ...f, defaultValue: "Add to cart" };
      if (s.type === "product_page" && f.key === "relatedHeading") return { ...f, defaultValue: "Complete the look" };
      if (s.type === "product_page" && f.key === "deliveryLines")
        return sample({ ...f, defaultValue: [{ text: "Delivery choices and prices are shown in your bag." }] });
      if (s.id === "cart_words" && f.key in BAG_WORDS) return { ...f, defaultValue: BAG_WORDS[f.key] };
      return f;
    });

  const extra =
    s.id === "header"
      ? HEADER_FIELDS
      : s.id === "footer"
        ? [shown(text("linksHeading", "Quick links heading", "Quick links")), ...FOOTER_FIELDS]
        : s.type === "product_page"
          ? PRODUCT_FIELDS
          : s.type === "size_guide"
            ? SIZE_GUIDE_FIELDS
            : s.id === "cart_words"
              ? BAG_FIELDS
              : [];
  const own = new Set(extra.map((f) => f.key));
  return [{ ...s, fields: [...fields.filter((f) => !own.has(f.key)), ...extra] }];
}

const kit: ThemeDefinition = {
  ...base,
  // "display": the design sets its own type scale.
  typography: "display",
  supportsWishlist: true,
  cartDrawer: {
    ...base.cartDrawer,
    orderNoteEnabled: false,
    // A live shop only shows the bar once the owner saves their own threshold.
    freeDeliveryEnabled: true,
    freeDeliveryThreshold: 50,
    upsellEnabled: true,
    upsellHeading: "Add a little extra",
    upsellMaxItems: 2,
  },
  // The posts sit after the photo and story.
  editableSections: [
    ...base.editableSections.flatMap(adapt).flatMap((s) => (s === story ? [s, latestPosts] : [s])),
    productCards,
    collectionPage,
    contactPage,
    journalPage,
  ],
};

/** The product page's own defaults, so its wording is the same before and after the settings are read. */
const productPageDefaults = Object.fromEntries(
  kit.editableSections!.filter((s) => s.type === "product_page").flatMap((s) => s.fields.map((f) => [f.key, f.defaultValue]))
);

// The design has one full-width add button: no quantity box, no price inside it.
export const theme: ThemeDefinition = { ...kit, productPage: { ...productPageDefaults, showQuantity: false, showPriceInButton: false, showLowStockNote: false } as ThemeDefinition["productPage"] };
export const lucintricTheme = theme;
export default theme;
