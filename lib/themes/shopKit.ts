/**
 * Shop kit: the shared section schema for shop themes (Gym wear, Home & DIY and later ones).
 *
 * A theme calls createShopKitTheme() with its own code, name, tokens and sample words.
 * Everything a visitor reads is a field here, so the theme editor (owner and admin) can
 * change it, and lists can be added to, removed from and reordered.
 * Menu links and submenus are not fields: they come from Dashboard > Menus.
 *
 * This file must stay plain data (no React): the registry generator evaluates it.
 */
import type { ThemeDefinition, ThemeFieldDefinition, ThemeSectionDefinition } from "./types";
import {
  createAnnouncementBarSection,
  createFooterSection,
  createHeaderSection,
  createNewsletterSection,
  withFieldDefaults,
} from "@/lib/themes/sectionBuilders";

export interface ShopKitPanel {
  image: string;
  eyebrow: string;
  heading: string;
  text: string;
  buttonLabel: string;
  buttonLink: string;
}

export interface ShopKitContent {
  announcement: string;
  logoText: string;
  heroPanels: ShopKitPanel[];
  slider: { eyebrow: string; heading: string; linkLabel: string };
  collections: { eyebrow: string; heading: string; tiles: { image: string; title: string; text: string; buttonLabel: string; link: string }[] };
  menuPanels: { menu: string; image: string; heading: string; text: string; linkLabel: string; link: string }[];
  sizeGuide: { columns: string; rows: { size: string; values: string }[]; fitHeading: string; fitNotes: string };
  specs: { heading: string; rows: { label: string; value: string; category: string }[] };
}

export interface ShopKitTokens {
  background: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  border: string;
  headingFont: string;
  bodyFont: string;
  labelFont: string;
  radius: number;
  buttonStyle: "solid" | "outline" | "pill";
}

export interface ShopKitOptions {
  code: string;
  name: string;
  version?: number;
  draft?: boolean;
  tokens: ShopKitTokens;
  content: ShopKitContent;
}

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const area = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "textarea", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });
const image = (key: string, label: string): ThemeFieldDefinition => ({ key, label, type: "image", defaultValue: "" });
const list = (
  key: string,
  label: string,
  itemFields: ThemeFieldDefinition[],
  defaultValue: unknown[],
  maxItems: number,
  hint?: string
): ThemeFieldDefinition => ({ key, label, type: "repeater", itemFields, defaultValue, maxItems, ...(hint ? { hint } : {}) });

function section(
  id: string,
  label: string,
  description: string,
  fields: ThemeFieldDefinition[],
  extra: Partial<ThemeSectionDefinition> = {}
): ThemeSectionDefinition {
  return { id, type: id, label, description, supportsToggle: true, defaultEnabled: true, reorderable: true, fields, ...extra };
}

export function createShopKitTheme(options: ShopKitOptions): ThemeDefinition {
  const { content, tokens } = options;

  const header = createHeaderSection({
    defaultLogoText: content.logoText,
    extraFields: [
      text("ctaLabel", "Header button label", "Shop all"),
      link("ctaLink", "Header button link", "/collections/all"),
      text("menuLabel", "Menu button word (phones)", "Menu"),
      text("closeLabel", "Close menu word", "Close"),
      text("searchLabel", "Search word", "Search"),
      text("bagLabel", "Bag word", "Bag"),
      list(
        "menuPanels",
        "Dropdown pictures",
        [
          text("menu", "Menu link it belongs to (exact name)", ""),
          image("image", "Picture"),
          text("heading", "Heading", ""),
          text("text", "Short text", ""),
          text("linkLabel", "Link label", ""),
          link("link", "Link", ""),
        ],
        content.menuPanels,
        8,
        "A picture and words shown inside a dropdown. Change the links and submenus in Dashboard > Menus."
      ),
    ],
  });

  const hero = section("split_hero", "Split-photo hero", "Two or three photos side by side, each with its own words and button", [
    list(
      "panels",
      "Photo panels",
      [
        image("image", "Photo"),
        image("mobileImage", "Phone photo (optional)"),
        text("eyebrow", "Small label", ""),
        text("heading", "Heading", ""),
        text("text", "Short text", ""),
        { key: "buttonLabel", label: "Button label", type: "text", buttonColour: true, defaultValue: "" },
        link("buttonLink", "Button link", ""),
      ],
      content.heroPanels,
      3
    ),
    {
      key: "height",
      label: "Height",
      type: "select",
      defaultValue: "tall",
      options: [
        { label: "Tall", value: "tall" },
        { label: "Medium", value: "medium" },
      ],
    },
  ]);

  const slider = section("product_slider", "Product slider", "A sideways row of products", [
    text("eyebrow", "Small label", content.slider.eyebrow),
    text("heading", "Heading", content.slider.heading),
    text("linkLabel", "Link label", content.slider.linkLabel),
    link("link", "Link", "/collections/all"),
    {
      key: "productIds",
      label: "Products",
      type: "product_multi",
      defaultValue: [],
      hint: "Pick and order products. Leave empty to show your newest ones.",
    },
    { key: "limit", label: "How many when none are picked", type: "number", defaultValue: 8 },
  ]);

  const collections = section("collection_grid", "Collection grid", "Picture tiles that lead to your collections", [
    text("eyebrow", "Small label", content.collections.eyebrow),
    text("heading", "Heading", content.collections.heading),
    {
      key: "columns",
      label: "Tiles per row on a computer",
      type: "select",
      defaultValue: "4",
      options: [
        { label: "2", value: "2" },
        { label: "3", value: "3" },
        { label: "4", value: "4" },
      ],
    },
    list(
      "tiles",
      "Tiles",
      [
        image("image", "Photo"),
        text("title", "Title", ""),
        text("text", "Short text", ""),
        { key: "buttonLabel", label: "Link label", type: "text", defaultValue: "" },
        link("link", "Link", "/collections/all"),
      ],
      content.collections.tiles,
      12
    ),
  ]);

  const newsletter = withFieldDefaults(
    createNewsletterSection({
      defaultHeading: "News from us",
      defaultSubheading: "Get new arrivals by email.",
      extraFields: [text("placeholder", "Email box hint", "you@example.com")],
    }),
    { backgroundColor: "", textColor: "" }
  );

  const productOnly = { pages: ["product"], previewPage: "product" } as Partial<ThemeSectionDefinition>;

  const buyBox = section(
    "product_page",
    "Product page words",
    "Words around the photos, options and buy button",
    [
      text("homeLabel", "Home link word", "Home"),
      text("shopLabel", "Shop link word", "Shop"),
      text("addToCartLabel", "Add to bag button", "Add to bag"),
      text("sizeGuideLabel", "Size guide link", "Size guide"),
      text("closeLabel", "Close word", "Close"),
    ],
    { ...productOnly, supportsToggle: false, reorderable: false }
  );

  const sizeGuide = section(
    "size_guide",
    "Size guide and fit notes",
    "A size table opened from the size picker, plus fit notes under the product",
    [
      text("title", "Size guide title", "Size guide"),
      text("columns", "Column names, separated by commas", content.sizeGuide.columns),
      list(
        "rows",
        "Sizes",
        [text("size", "Size", ""), text("values", "Measurements, separated by commas", "")],
        content.sizeGuide.rows,
        30
      ),
      text("fitHeading", "Fit notes heading", content.sizeGuide.fitHeading),
      area("fitNotes", "Fit notes", content.sizeGuide.fitNotes),
    ],
    productOnly
  );

  const specs = section(
    "product_specs",
    "Product specs",
    "A table such as size, finish and coverage",
    [
      text("heading", "Heading", content.specs.heading),
      list(
        "rows",
        "Specs",
        [
          text("label", "Name", ""),
          text("value", "Value", ""),
          text("category", "Only for this collection (its name, optional)", ""),
        ],
        content.specs.rows,
        40
      ),
    ],
    productOnly
  );

  const cart = section(
    "cart_words",
    "Cart drawer words",
    "Words in the bag that slides in from the side",
    [
      text("title", "Title", "Your bag"),
      text("emptyTitle", "Empty bag heading", "Your bag is empty"),
      text("emptyText", "Empty bag text", "Add something you like and it shows here."),
      text("continueLabel", "Keep shopping button", "Continue shopping"),
      text("subtotalLabel", "Subtotal word", "Subtotal"),
      text("totalLabel", "Total word", "Total"),
      text("totalBeforeDeliveryLabel", "Total before delivery", "Total before delivery"),
      text("checkoutLabel", "Checkout button", "Checkout"),
      text("payingLabel", "While opening payment", "Going to payment..."),
      text("removeLabel", "Remove word", "Remove"),
      text("discountLabel", "Discount code heading", "Discount code"),
      text("discountPlaceholder", "Discount box hint", "Enter a code"),
      text("applyLabel", "Apply button", "Apply"),
    ],
    { supportsToggle: false, reorderable: false, pages: ["cart"], previewPage: "cart" }
  );

  const footer = createFooterSection({
    extraFields: [
      text("linksHeading", "Links heading", "Help"),
      text("followHeading", "Social links heading", "Follow"),
      text("contactHeading", "Contact heading", "Contact"),
      { key: "email", label: "Contact email", type: "text", defaultValue: "", placeholder: "hello@yourdomain.com" },
      text("phone", "Contact phone", ""),
      area("address", "Address", ""),
    ],
  });

  const color = (key: keyof ShopKitTokens, label: string) => ({ key, label, type: "color" as const, defaultValue: String(tokens[key]) });
  const font = (key: keyof ShopKitTokens, label: string) => ({ key, label, type: "font" as const, defaultValue: String(tokens[key]) });

  return {
    code: options.code,
    name: options.name,
    version: options.version ?? 1,
    ...(options.draft ? { draft: true } : {}),
    supportsReviews: true,
    typography: "editorial",
    editableTokens: [
      color("background", "Page background"),
      color("surface", "Panels and cards"),
      color("text", "Text"),
      color("muted", "Quiet text"),
      color("accent", "Accent"),
      color("accentText", "Text on accent"),
      color("border", "Hairline borders"),
      font("headingFont", "Heading font"),
      font("bodyFont", "Body font"),
      font("labelFont", "Small label font"),
      { key: "radius", label: "Corner rounding", type: "text", defaultValue: tokens.radius },
      {
        key: "buttonStyle",
        label: "Button shape",
        type: "select",
        defaultValue: tokens.buttonStyle,
        options: [
          { label: "Solid", value: "solid" },
          { label: "Outline", value: "outline" },
          { label: "Pill", value: "pill" },
        ],
      },
    ] as ThemeDefinition["editableTokens"],
    editableSections: [
      createAnnouncementBarSection({ defaultText: content.announcement }),
      header,
      hero,
      slider,
      collections,
      newsletter,
      buyBox,
      sizeGuide,
      specs,
      cart,
      footer,
    ],
  };
}
