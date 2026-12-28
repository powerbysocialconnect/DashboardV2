/**
 * Plain-language editor metadata for the shared section types.
 *
 * The section builders (lib/themes/sectionBuilders.ts) are used by most themes, so the
 * owner-facing words live here once: a plain label, a one-line hint, whether the field
 * is Simple or Advanced, and which settings group it sits in. `withEditorMetadata(theme)`
 * lays this over a theme definition.
 *
 * Rules (docs/EDITOR_CONTRACTS.md): at most MAX_SIMPLE_FIELDS_PER_SECTION simple fields
 * per section; everything else is Advanced, never removed. A theme's own metadata wins:
 * a field that already sets `level`, `group` or `hint` keeps it, and `labels` are only
 * replaced when the theme kept the builder's default label.
 */

import type {
  EditorZone,
  ThemeDefinition,
  ThemeFieldDefinition,
  ThemeSectionDefinition,
  ThemeTokenDefinition,
} from "./types";

type FieldMeta = Partial<
  Pick<ThemeFieldDefinition, "label" | "hint" | "level" | "group" | "visibleWhen" | "placeholder">
>;

const S = "simple" as const;
const A = "advanced" as const;

/** Per section type, per field key. Fields not listed keep the engine's inferred level. */
export const SHARED_FIELD_META: Record<string, Record<string, FieldMeta>> = {
  announcement_bar: {
    text: { label: "Message", hint: "One short line shown above your header.", level: S },
    linkLabel: { label: "Link words", hint: "For example Shop now. Leave empty for no link.", level: S },
    linkUrl: { label: "Link opens", level: S },
    backgroundColor: { label: "Bar colour", hint: "Leave empty to use your theme accent colour.", level: A, group: "style" },
    textColor: { label: "Bar text colour", hint: "Leave empty to use your theme accent text colour.", level: A, group: "style" },
    marquee: { label: "Scroll the message across the bar", level: A, group: "layout" },
    marqueeSecondText: {
      label: "Second scrolling message",
      level: A,
      visibleWhen: { field: "marquee", equals: true },
    },
  },
  header: {
    logoText: { label: "Store name (when you have no logo)", hint: "Shown where your logo would be.", level: S },
    sticky: { label: "Keep the header in view while scrolling", level: A, group: "layout" },
    iconStyle: { label: "Cart and search buttons", level: A, group: "layout" },
    showWishlist: { label: "Show the wishlist heart", level: S },
    searchLabel: { label: "Search button words", level: A },
    bagLabel: { label: "Cart button words", level: A },
  },
  hero: {
    variant: { label: "Banner layout", level: A, group: "layout" },
    desktopImage: { label: "Banner picture", hint: "Wide picture, about 1920 x 800 pixels.", level: S },
    mobileImage: { label: "Phone picture (optional)", hint: "Tall picture, about 1080 x 1350 pixels. Leave empty to reuse the banner picture.", level: S },
    eyebrow: { label: "Small line above the heading", level: A },
    overlayHeading: { label: "Heading", level: S },
    overlaySubheading: { label: "Text under the heading", level: S },
    ctaLabel: { label: "Button words", level: S },
    ctaLink: { label: "Button opens", level: S },
    insetImage: { label: "Second picture (optional)", hint: "A smaller picture shown on the framed layout.", level: A },
    imageShape: { label: "Picture shape", level: A, group: "layout" },
    panelColor: { label: "Panel colour", level: A, group: "style" },
    imageSide: { label: "Which side the picture sits on", level: A, group: "layout" },
    splitRatio: { label: "Picture and text widths", level: A, group: "layout" },
    cardPosition: { label: "Where the text card sits", level: A, group: "layout" },
    cardColor: { label: "Text card colour", level: A, group: "style" },
    overlayPosition: { label: "Where the text sits", level: A, group: "layout" },
  },
  brand_statement: {
    heading: { label: "Heading or quote", level: S },
    body: { label: "Text", level: S },
  },
  service_features: {
    items: { label: "Selling points", hint: "Short points such as Free delivery or Easy returns.", level: S },
    style: { label: "How the points are shown", level: A, group: "layout" },
    stripBgColor: { label: "Strip colour", level: A, group: "style" },
    stripTextColor: { label: "Strip text colour", level: A, group: "style" },
    separator: { label: "Mark between points", level: A },
  },
  collection_promo: {
    heading: { label: "Heading", level: S },
    tiles: { label: "Picture cards", hint: "Each card has a picture, a title and a button.", level: S },
    variant: { label: "Layout", level: A, group: "layout" },
  },
  logo_cloud: {
    heading: { label: "Heading", level: S },
    logos: { label: "Logos or names", hint: "Press or brands you want to show.", level: S },
  },
  social_grid: {
    variant: { label: "Layout", level: A, group: "layout" },
    heading: { label: "Heading", level: S },
    instagramHandle: { label: "Instagram name", hint: "Without the @ sign.", level: S },
    image1: { label: "Picture 1", level: S },
    image2: { label: "Picture 2", level: S },
    image3: { label: "Picture 3", level: S },
    image4: { label: "Picture 4", level: S },
    image5: { label: "Picture 5", level: A },
    image6: { label: "Picture 6", level: A },
  },
  newsletter: {
    variant: { label: "Layout", level: A, group: "layout" },
    heading: { label: "Heading", level: S },
    subheading: { label: "Text under the heading", level: S },
    buttonLabel: { label: "Button words", level: S },
    placeholder: { label: "Words inside the email box", level: A },
    consentText: {
      label: "Privacy consent line",
      hint: "Short line shown under the sign-up box. Saved with each sign-up.",
      level: S,
    },
    newsletterAction: {
      label: "Forward sign-ups to an outside email tool (optional)",
      hint:
        "Sign-ups always save to your Subscribers list. Add an HTTPS form link here only if you also want to forward them to an outside email tool.",
      level: A,
    },
    newsletterFieldName: {
      label: "Email box name",
      hint: "Your email tool tells you this. It is usually email.",
      level: A,
    },
    backgroundColor: { label: "Background colour", level: A, group: "style" },
    textColor: { label: "Text colour", level: A, group: "style" },
    quote: { label: "Short note beside the form", level: S },
    quoteCaption: { label: "Who the note is from", level: S },
  },
  footer: {
    brandName: { label: "Store name", level: S },
    brandDescription: { label: "Short description", level: S },
    copyrightText: { label: "Small print", hint: "For example your store name and the year.", level: S },
    style: { label: "Footer layout", level: A, group: "layout" },
    backgroundColor: { label: "Footer colour", level: A, group: "style" },
    showSocialLinks: { label: "Show social media links", level: S },
    linkColumns: {
      label: "Link columns",
      hint: "One link per line, written as: Words | /address. Your footer menu is used when you have one.",
      level: A,
    },
  },
  featured_products: {
    variant: { label: "Layout", level: A, group: "layout" },
    heading: { label: "Heading", level: S },
    sourceType: { label: "Which products to show", hint: "Your newest products, one category, or products you pick yourself.", level: S },
    categoryId: {
      label: "Category",
      hint: "Leave empty to show all products.",
      level: S,
      visibleWhen: { field: "sourceType", equals: "category" },
    },
    productIds: {
      label: "Products I pick",
      hint: "Choose the products to show, in the order you like.",
      level: S,
      visibleWhen: { field: "sourceType", equals: "manual" },
    },
    sortBy: { label: "Order", level: A, group: "layout" },
    limit: { label: "How many products", level: S },
    ctaLabel: { label: "Link words under the products", level: A },
    ctaLink: { label: "Link opens", level: A },
    columns: { label: "Products per row", level: A, group: "layout" },
    cardLayout: { label: "Card layout", level: A, group: "layout" },
    showQuickAdd: { label: "Show a quick add button", level: A, group: "layout" },
    quickAddLabel: { label: "Quick add button words", level: A },
    showSaleBadge: { label: "Show a Sale badge", level: A, group: "layout" },
    carousel: { label: "Swipeable row", hint: "Show products in a row that scrolls sideways.", level: A, group: "layout" },
    showArrows: { label: "Show arrows on the swipeable row", level: A, group: "layout" },
  },
  category_grid: {
    variant: { label: "Layout", level: A, group: "layout" },
    heading: { label: "Heading", level: S },
    source: { label: "Which categories to show", level: S },
    columns: { label: "Categories per row", level: A, group: "layout" },
    shape: { label: "Picture shape", level: A, group: "layout" },
    ctaLabel: { label: "Link words", level: A },
    ctaLink: { label: "Link opens", level: A },
  },
  promotional_banner: {
    variant: { label: "Layout", level: A, group: "layout" },
    heading: { label: "Heading", level: S },
    description: { label: "Text", level: S },
    buttonLabel: { label: "Button words", level: S },
    buttonLink: { label: "Button opens", level: S },
    image: { label: "Picture", level: S },
    imageSide: { label: "Which side the picture sits on", level: A, group: "layout" },
    imageWidth: { label: "Picture width", level: A, group: "layout" },
    panelColor: { label: "Panel colour", level: A, group: "style" },
  },
  testimonials: {
    variant: { label: "Layout", level: A, group: "layout" },
    heading: { label: "Heading", level: S },
    items: { label: "Customer quotes", hint: "Quotes you type in yourself. They are not star ratings.", level: S },
  },
  image_text: {
    variant: { label: "Layout", level: A, group: "layout" },
    image: { label: "Picture", level: S },
    imageAlt: {
      label: "Picture description",
      hint: "Read aloud to people who cannot see the picture.",
      level: A,
    },
    imagePosition: { label: "Which side the picture sits on", level: A, group: "layout" },
    heading: { label: "Heading", level: S },
    body: { label: "Text", level: S },
    ctaLabel: { label: "Button words", level: S },
    ctaLink: { label: "Button opens", level: S },
  },
};

/** Repeater item fields, keyed `type.repeaterKey`. */
export const SHARED_ITEM_META: Record<string, Record<string, FieldMeta>> = {
  "service_features.items": {
    title: { label: "Title" },
    subtitle: { label: "Text" },
    icon: { label: "Small picture (optional)" },
  },
  "collection_promo.tiles": {
    image: { label: "Picture" },
    eyebrow: { label: "Small line above the title" },
    title: { label: "Title" },
    buttonLabel: { label: "Button words" },
    buttonLink: { label: "Button opens" },
  },
  "logo_cloud.logos": {
    name: { label: "Name" },
    image: { label: "Logo picture (optional)" },
  },
  "testimonials.items": {
    quote: { label: "Quote" },
    name: { label: "Name" },
    role: { label: "Detail (optional)" },
  },
  "footer.linkColumns": {
    title: { label: "Column title" },
    links: { label: "Links", hint: "One per line: Words | /address" },
  },
};

export const SHARED_SECTION_META: Record<string, { label?: string; hint?: string; zone?: EditorZone }> = {
  announcement_bar: { label: "Announcement bar", hint: "A thin strip of news above your header.", zone: "header" },
  header: { label: "Header", hint: "Your logo, menu and cart button.", zone: "header" },
  hero: { label: "Main banner", hint: "The first big picture people see." },
  brand_statement: { label: "Brand message", hint: "A short line about what you stand for." },
  service_features: { label: "Selling points", hint: "Short points such as free delivery." },
  collection_promo: { label: "Picture cards", hint: "Side-by-side cards that point to a category or page." },
  logo_cloud: { label: "As seen in", hint: "Press or brand names you want to show off." },
  social_grid: { label: "Instagram pictures", hint: "A grid of pictures with a link to your Instagram." },
  newsletter: { label: "Email sign-up", hint: "A box where visitors join your email list." },
  footer: { label: "Footer", hint: "The bottom of every page: about, links and small print.", zone: "footer" },
  featured_products: { label: "Products", hint: "A row or grid of your products." },
  category_grid: { label: "Categories", hint: "Pictures of your categories that open each one." },
  promotional_banner: { label: "Promotion", hint: "A panel with a heading, text, button and picture." },
  testimonials: { label: "Customer quotes", hint: "What your customers say." },
  image_text: { label: "Picture with text", hint: "A picture beside a heading, some text and a button." },
};

/**
 * Plain replacements for the builders' default section descriptions (the line the editor
 * shows under a section name). Only an exact match is replaced, so a theme's own
 * description is never overwritten.
 */
const PLAIN_DESCRIPTIONS: Record<string, string> = {
  "Top-of-page promotional strip": "A thin strip of news above your header.",
  "Logo, navigation links, and cart icon": "Your logo, menu links and cart button.",
  "Full-width hero image with optional overlay text": "A big picture across the page, with text on top.",
  "Centered quote or tagline section": "A short line or quote in the middle of the page.",
  "Icon grid highlighting key selling points": "Short points such as free delivery, each with a small picture.",
  "Row of publication or brand logos": "A row of press or brand names and logos.",
  "Side-by-side promotional image cards": "Picture cards side by side that open a category or page.",
  "Product grid with heading and archive link": "A heading and your products, with a link to see them all.",
  "Grid of store categories": "Pictures of your categories that open each one.",
  "Email signup section": "A box where visitors join your email list.",
  "Instagram-style image grid with follow link": "A grid of pictures with a link to your Instagram.",
  "Bottom section with brand info, links, and legal": "The bottom of every page: about, links and small print.",
  "Panel with heading, text, button and image": "A heading, some text, a button and a picture.",
  "Customer quotes typed by the merchant (no star ratings)": "Quotes from customers that you type in yourself, not star ratings.",
};

/** Theme colour and font settings: plain labels only (they are already grouped by the editor). */
export const SHARED_TOKEN_LABELS: Record<string, string> = {
  background: "Page colour",
  surface: "Card colour",
  text: "Text colour",
  muted: "Soft text colour",
  accent: "Main colour (buttons and highlights)",
  accentText: "Text on the main colour",
  border: "Line colour",
  headingFont: "Heading font",
  bodyFont: "Text font",
  radius: "Rounded corners",
  buttonStyle: "Button style",
};

function applyField(field: ThemeFieldDefinition, meta: FieldMeta | undefined): ThemeFieldDefinition {
  if (!meta) return field;
  const next: ThemeFieldDefinition = { ...field };
  // The theme's own words win; the shared plain label only replaces the builder's default.
  if (meta.label) next.label = meta.label;
  if (meta.hint && !field.hint) {
    next.hint = meta.hint;
    delete next.helpText;
  }
  if (meta.level && !field.level) next.level = meta.level;
  if (meta.group && !field.group) next.group = meta.group;
  if (meta.visibleWhen && !field.visibleWhen) next.visibleWhen = meta.visibleWhen;
  return next;
}

export function withSectionMetadata(
  section: ThemeSectionDefinition,
  fieldMeta: Record<string, Record<string, FieldMeta>> = SHARED_FIELD_META,
  sectionMeta: Record<string, { label?: string; hint?: string; zone?: EditorZone }> = SHARED_SECTION_META
): ThemeSectionDefinition {
  const byKey = fieldMeta[section.type];
  const sm = sectionMeta[section.type];
  const fields = section.fields.map((f) => {
    const withMeta = applyField(f, byKey?.[f.key]);
    const items = SHARED_ITEM_META[`${section.type}.${f.key}`];
    if (items && withMeta.itemFields) {
      return {
        ...withMeta,
        itemFields: withMeta.itemFields.map((i) => applyField(i, items[i.key])),
      };
    }
    return withMeta;
  });
  return {
    ...section,
    ...(section.description && PLAIN_DESCRIPTIONS[section.description]
      ? { description: PLAIN_DESCRIPTIONS[section.description] }
      : {}),
    ...(sm?.label ? { label: sm.label } : {}),
    ...(sm?.hint && !section.hint ? { hint: sm.hint } : {}),
    ...(sm?.zone && !section.zone ? { zone: sm.zone } : {}),
    fields,
  };
}

export function withEditorMetadata(theme: ThemeDefinition): ThemeDefinition {
  const tokens: ThemeTokenDefinition[] | undefined = theme.editableTokens?.map((t) => ({
    ...t,
    label: SHARED_TOKEN_LABELS[t.key] ?? t.label,
  }));
  return {
    ...theme,
    ...(tokens ? { editableTokens: tokens } : {}),
    editableSections: theme.editableSections.map((s) => withSectionMetadata(s)),
  };
}
