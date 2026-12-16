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
  draft: true,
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
      columns: "Size, Chest (cm), Waist (cm), Hips (cm)",
      rows: [
        { size: "XS", values: "84–89, 66–71, 89–94" },
        { size: "S", values: "90–95, 72–77, 95–100" },
        { size: "M", values: "96–101, 78–83, 101–106" },
        { size: "L", values: "102–108, 84–90, 107–113" },
        { size: "XL", values: "109–116, 91–98, 114–120" },
      ],
      fitHeading: "Fit",
      fitNotes: "Close, stretchy fit. Take your usual size, or size up for a looser feel.",
    },
    specs: { heading: "Fabric and care", rows: [{ label: "Care", value: "Wash cold with like colours. No softener.", category: "" }] },
  },
});

const text = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "text", defaultValue });
const link = (key: string, label: string, defaultValue: string): ThemeFieldDefinition => ({ key, label, type: "url", defaultValue });

/** Fields a section has on top of the kit's. */
const EXTRA_FIELDS: Record<string, ThemeFieldDefinition[]> = {
  header: [
    link("pinterestLink", "Pinterest link (empty hides it)", ""),
    text("accountLabel", "Account link word", "My account"),
    link("accountLink", "Account link", "/orders"),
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
    focus: "center",
    mobileFocus: "center",
  }));
  return {
    ...field,
    defaultValue: rows,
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
    ...field,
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
        sample(text("imageAlt", "Full-length photo description (for screen readers)", "")),
        image("largeImage", "Large photo"),
        sample(text("largeImageAlt", "Large photo description (for screen readers)", "")),
        sample(text("linkLabel", "Link label", ""), "Shop all"),
        link("link", "Link", ""),
        sample({ key: "caption", label: "Caption (a new line starts a new row)", type: "textarea", defaultValue: "" }),
      ],
      defaultValue: PAIR,
    }),
    { key: "grayscale", label: "Show the photos in black and white", type: "boolean", defaultValue: true },
  ],
};

function adapt(section: ThemeSectionDefinition): ThemeSectionDefinition {
  const empty = EMPTY_BY_DEFAULT[section.id] ?? [];
  return {
    ...section,
    fields: [
      ...section.fields.map((f) => {
        if (section.id === "split_hero" && f.key === "panels") return heroPanels(f);
        if (section.id === "collection_grid" && f.key === "tiles") return categoryTiles(f);
        if (section.id === "collection_grid" && f.key === "columns") return { ...f, defaultValue: "2" };
        const live = SAMPLE_HEADINGS[section.id]?.[f.key];
        if (live) return { ...f, isDemo: true, isSample: true, liveValue: live };
        return empty.includes(f.key) ? { ...f, defaultValue: "" } : f;
      }),
      ...(EXTRA_FIELDS[section.id] ?? []),
    ],
  };
}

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

export const theme: ThemeDefinition = {
  ...base,
  typography: "display",
  // The editorial pair sits between the product row and the category tiles.
  editableSections: [
    ...base.editableSections.map(adapt).flatMap((s) => (s.id === "product_slider" ? [s, editorialPair] : [s])),
    productCards,
  ],
};
export const repvaleTheme = theme;
export default theme;
