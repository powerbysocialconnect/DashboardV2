/**
 * PixeoCommerce Stalls — Shared Schema Builder for Stall Themes
 *
 * Every section is editable, reorderable, and hideable (Groundwork editability baseline).
 * Customisation settings (plan section 5) are exposed as theme tokens so both the seller
 * Theme Editor and the Admin Theme Editor can edit them.
 */

import type { SellerShippingService } from "@/lib/stalls/shipping";
import type {
  ThemeColorPreset,
  ThemeDefinition,
  ThemeFieldDefinition,
  ThemeSectionDefinition,
  ThemeTokenDefinition,
} from "@/lib/themes/types";
import { createAnnouncementBarSection, createNewsletterSection } from "@/lib/themes/sectionBuilders";
import type { StallButtonStyle, StallCardStyle, StallIconSetName } from "@/lib/stalls/look";

const text = (
  key: string,
  label: string,
  defaultValue: string,
  extra?: Partial<ThemeFieldDefinition>
): ThemeFieldDefinition => ({
  key,
  label,
  type: "text",
  defaultValue,
  ...extra,
});

const area = (
  key: string,
  label: string,
  defaultValue: string,
  extra?: Partial<ThemeFieldDefinition>
): ThemeFieldDefinition => ({
  key,
  label,
  type: "textarea",
  defaultValue,
  ...extra,
});

const img = (
  key: string,
  label: string,
  defaultValue: string,
  extra?: Partial<ThemeFieldDefinition>
): ThemeFieldDefinition => ({
  key,
  label,
  type: "image",
  defaultValue,
  ...extra,
});

const url = (
  key: string,
  label: string,
  defaultValue: string,
  extra?: Partial<ThemeFieldDefinition>
): ThemeFieldDefinition => ({
  key,
  label,
  type: "url",
  defaultValue,
  ...extra,
});

const select = (
  key: string,
  label: string,
  defaultValue: string,
  options: Array<[value: string, label: string]>,
  helpText?: string
): ThemeTokenDefinition => ({
  key,
  label,
  type: "select",
  defaultValue,
  options: options.map(([value, optionLabel]) => ({ value, label: optionLabel })),
  ...(helpText ? { helpText } : {}),
});

const colour = (key: string, label: string, defaultValue = "", helpText?: string): ThemeTokenDefinition => ({
  key,
  label,
  type: "color",
  defaultValue,
  ...(helpText ? { helpText } : {}),
});

const PATTERN_OPTIONS: Array<[string, string]> = [
  ["grid", "Grid"],
  ["dots", "Dots"],
  ["stripes", "Stripes"],
  ["checks", "Checks"],
];

/** Every look setting of a stall theme. An empty colour follows the palette. */
function stallTokens(
  palette: ThemeColorPreset,
  look: StallThemePresetOptions["look"]
): ThemeTokenDefinition[] {
  return [
    colour("background", "Page background", palette.background),
    colour("surface", "Panels", palette.surface),
    colour("text", "Text", palette.text),
    colour("muted", "Soft text", palette.muted),
    colour("accent", "Main colour", palette.accent),
    colour("accentText", "Text on main colour", palette.accentText),
    colour("border", "Lines", palette.border),
    colour("headingColor", "Headings"),
    colour("priceColor", "Prices"),
    colour("cardBg", "Item cards"),
    colour("soldBg", "Sold tag"),
    colour("soldText", "Sold tag text"),
    colour("bannerBg", "Banner behind the photo"),
    colour("bannerText", "Banner text"),
    colour("shareBg", "Share box"),
    colour("shareText", "Share box text"),
    colour("playerBg", "Music player"),
    colour("playerText", "Music player text"),
    colour("footerBg", "Footer"),
    colour("footerText", "Footer text"),
    colour("stockBg", "Stock label"),
    colour("stockText", "Stock label text"),
    colour("openBg", "Open label", look.status.openBg),
    colour("openText", "Open label text", look.status.openText),
    colour("closedBg", "Closed label", look.status.closedBg),
    colour("closedText", "Closed label text", look.status.closedText),
    colour("bgTo", "Page gradient, second colour", "", "Used when the page background is a gradient."),
    select(
      "colorMode",
      "Light or dark",
      "auto",
      [
        ["auto", "As the palette"],
        ["light", "Light"],
        ["dark", "Dark"],
      ],
      "Works with every palette."
    ),
    { key: "headingFont", label: "Heading font", type: "font", defaultValue: look.headingFont },
    { key: "bodyFont", label: "Body font", type: "font", defaultValue: look.bodyFont },
    select("headingStyle", "Heading slant", look.headingStyle, [
      ["normal", "Straight"],
      ["italic", "Italic"],
    ]),
    select("headingWeight", "Heading weight", look.headingWeight, [
      ["400", "Regular"],
      ["700", "Bold"],
      ["900", "Extra bold"],
    ]),
    select("buttonStyle", "Button style", look.buttonStyle, [
      ["pill", "Pill"],
      ["rounded", "Rounded"],
      ["square", "Square"],
      ["outline", "Outline"],
      ["soft", "Soft"],
      ["hard-shadow", "Hard shadow"],
      ["text", "Underlined text"],
    ]),
    select("buttonPack", "Button pack", "none", [
      ["none", "None"],
      ["mochi-cat", "Mochi Cat cat-style buttons"],
    ]),
    select("cardStyle", "Card style", look.cardStyle, [
      ["rounded", "Rounded, flat"],
      ["square", "Square, flat"],
      ["border", "Border"],
      ["shadow", "Shadow"],
    ]),
    select("iconSet", "Icons", look.iconSet, [
      ["stamp", "Stamp"],
      ["signal", "Signal"],
      ["gel", "Gel"],
    ]),
    select("bannerHeight", "Banner height", "regular", [
      ["short", "Short"],
      ["regular", "Regular"],
      ["tall", "Tall"],
    ]),
    select("gridColumns", "Items in a row (computer)", "4", [
      ["4", "4"],
      ["3", "3"],
      ["2", "2"],
    ]),
    select("spacing", "Space between sections", "regular", [
      ["compact", "Compact"],
      ["regular", "Regular"],
      ["roomy", "Roomy"],
    ]),
    select("corners", "Corner roundness", "medium", [
      ["none", "None"],
      ["small", "Small"],
      ["medium", "Medium"],
      ["large", "Large"],
      ["extra", "Extra large"],
    ]),
    select("bgStyle", "Page background", look.pageBackground, [
      ["none", "Plain colour"],
      ["gradient", "Gradient"],
      ["photo", "Own image"],
      ["pattern", "Pattern"],
      ["grain", "Paper texture"],
    ]),
    select("bgPattern", "Page pattern", look.pattern, PATTERN_OPTIONS, "Used when the page background is a pattern."),
    {
      key: "bgPhotoUrl",
      label: "Page background image",
      type: "image",
      defaultValue: "",
      helpText: "Used when the page background is your own image.",
    },
  ];
}

/** Gives a section its own background: gradient, image, pattern or texture. Plain colour is in Section colours. */
function withStallBackground(section: ThemeSectionDefinition): ThemeSectionDefinition {
  if (section.id === "announcement_bar") return section;
  const when = (...kinds: string[]): Partial<ThemeFieldDefinition> => ({
    group: "style",
    visibleWhen: { field: "bgKind", in: kinds },
  });
  return {
    ...section,
    fields: [
      ...section.fields,
      {
        key: "bgKind",
        label: "Section background",
        type: "select",
        group: "style",
        defaultValue: "theme",
        options: [
          { value: "theme", label: "None, or the section colour" },
          { value: "gradient", label: "Gradient" },
          { value: "photo", label: "Own image" },
          { value: "pattern", label: "Pattern" },
          { value: "grain", label: "Paper texture" },
        ],
      },
      { key: "bgFrom", label: "Background colour", type: "color", defaultValue: "", ...when("gradient", "photo", "pattern", "grain") },
      { key: "bgTo", label: "Second colour", type: "color", defaultValue: "", ...when("gradient") },
      { key: "bgImage", label: "Background image", type: "image", defaultValue: "", ...when("photo") },
      {
        key: "bgPattern",
        label: "Pattern",
        type: "select",
        defaultValue: "grid",
        options: PATTERN_OPTIONS.map(([value, label]) => ({ value, label })),
        ...when("pattern"),
      },
    ],
  };
}

export interface StallThemePresetOptions {
  code: string;
  name: string;
  description: string;
  /** Plan tier label shown in theme metadata. Defaults to "Stall Basic". */
  minPlan?: string;
  /** Optional one-off price in pence for lower tiers (e.g. 299 for 2.99 GBP on Stall Basic). */
  pricePence?: number;
  /** Plans that include this theme for free (e.g. ["stall-plus", "stall-pro"]). */
  freeOnPlans?: readonly string[];
  /** Optional decorative mascot image rendered in the cart drawer header. */
  cartMascot?: string;
  /** Optional desktop masthead navigation (Items dropdown + Share stall link). Off for other themes. */
  headerNav?: boolean;
  /** Optional: show plain item prices in cart rows with the one-time 50p per-order fee note, and sample postage in preview. */
  allInCart?: boolean;
  /** Optional: always format prices with two decimal places. */
  exactPrices?: boolean;
  /** Optional: render a desktop CATEGORIES list below the seller card in the left column. */
  sidebarCategories?: boolean;
  /**
   * Opt-in editorial layout: wordmark masthead, hero kicker and caption, portrait cards with
   * item details and a second photo, and the lookbook item page and cart. Off for other themes.
   */
  lookbook?: boolean;
  /** Starting value of every look setting. Nothing about the look lives in code or CSS. */
  look: {
    headingFont: string;
    bodyFont: string;
    headingStyle: "normal" | "italic";
    headingWeight: "400" | "700" | "900";
    buttonStyle: StallButtonStyle;
    cardStyle: StallCardStyle;
    iconSet: StallIconSetName;
    pageBackground: "none" | "pattern" | "gradient" | "grain";
    pattern: "grid" | "dots" | "stripes" | "checks";
    /** The open and closed labels keep their colour in every palette. */
    status: { openBg: string; openText: string; closedBg: string; closedText: string };
  };
  /** Ready-made palettes, the theme's own first. Stall Basic picks one of these. */
  colorPresets: ThemeColorPreset[];
  sample: {
    stallName: string;
    heroTitle: string;
    heroSubtitle: string;
    heroSubline?: string;
    heroCtaLabel?: string;
    bannerImage: string;
    bannerFocus: "left" | "center" | "right";
    avatarImage: string;
    location: string;
    bio: string;
    socials: Array<{ slug: string; label: string; handle: string; bgColor: string; fgColor: string }>;
    socialShape: "circle" | "square" | "plain" | "outline";
    pinnedTitle: string;
    pinnedMeta: string;
    pinnedPrice: number;
    pinnedImage: string;
    pinnedPostage: number;
    pinnedPostageService: string;
    pinnedCategory: string;
    pinnedDescription: string;
    pinnedSize: string;
    pinnedCondition: string;
    pinnedFacts?: Array<{ label: string; value: string }>;
    /* The fields below are only read by the lookbook layout. */
    heroKicker?: string;
    heroCaption?: string;
    pinnedKicker?: string;
    catalogNote?: string;
    /** The example item page, when it differs from the pinned card (for example on sale). */
    itemPage?: { price?: number; wasPrice?: number; sizes: string[]; colours: string[] };
    /** False when the demo's items take no offers. Default: they do. */
    acceptOffers?: boolean;
    shippingServices?: SellerShippingService[];
    cartItems?: Array<{ id: string; name: string; price: number; postage: number; image: string; meta: string }>;
    pinnedGallery: string[];
    pinnedOneOfOne: boolean;
    pinnedDigital: boolean;
    embedEnabled: boolean;
    embedUrl: string;
    embedProviderLabel: string;
    embedTitle: string;
    embedArtist: string;
    embedCover: string;
    catalogHeading: string;
    categories: string[];
    items: Array<{
      id: string;
      title: string;
      price: number;
      category: string;
      image: string;
      sold: boolean;
      size?: string;
      condition?: string;
      /** Lookbook layout only. */
      postage?: number;
      ref?: string;
      tag?: string;
      altImage?: string;
    }>;
    shareUrl: string;
    qrImage: string;
  };
}

/** Stall themes that never get the sign-up box (La Famous Boutique stays exactly as designed). */
export const STALL_THEMES_WITHOUT_NEWSLETTER: readonly string[] = ["la-famous-boutique"];

export function createStallThemeDefinition(opts: StallThemePresetOptions): ThemeDefinition {
  const palette = opts.colorPresets[0];
  const sections: ThemeSectionDefinition[] = [
    createAnnouncementBarSection({
      defaultText: "",
      defaultBg: "",
      defaultTextColor: "",
      supportsToggle: true,
    }),
    {
      id: "header",
      type: "stall_header",
      zone: "header",
      pages: ["home", "product"],
      label: "Stall masthead",
      helpTip: { text: "Edit the stall name and preview badge shown in the top bar." },
      supportsToggle: false,
      reorderable: false,
      fields: [
        text("stallName", "Stall name", opts.sample.stallName, { isDemo: true, hint: "Leave as it is to use your stall's own name." }),
        {
          key: "showSampleBadge",
          label: "Show the sample badge in previews",
          type: "boolean",
          defaultValue: true,
        },
      ],
    },
    {
      id: "profile",
      type: "stall_profile",
      zone: "page",
      pages: ["home"],
      label: "Banner & profile",
      helpTip: { text: "Edit your stall banner, profile photo, open/closed badge, bio, and social links." },
      supportsToggle: true,
      reorderable: true,
      fields: [
        img("bannerImage", "Banner image", opts.sample.bannerImage),
        {
          key: "bannerFocus",
          label: "Photo position on phones",
          type: "select",
          defaultValue: opts.sample.bannerFocus,
          options: [
            { label: "Left", value: "left" },
            { label: "Middle", value: "center" },
            { label: "Right", value: "right" },
          ],
        },
        text("heroTitle", "Banner headline", opts.sample.heroTitle, { isDemo: true, hint: "Leave as it is to use your stall's own name." }),
        text("heroSubtitle", "Banner tagline", opts.sample.heroSubtitle, { isDemo: true }),
        ...(opts.sample.heroSubline !== undefined
          ? [text("heroSubline", "Banner description", opts.sample.heroSubline, { isDemo: true, liveValue: "" })]
          : []),
        ...(opts.sample.heroCtaLabel !== undefined
          ? [text("heroCtaLabel", "Banner button label", opts.sample.heroCtaLabel, { isDemo: true, liveValue: "" })]
          : []),
        ...(opts.lookbook
          ? [
              text("heroKicker", "Line above the headline", opts.sample.heroKicker ?? "", { isDemo: true, liveValue: "" }),
              text("heroCaption", "Photo caption", opts.sample.heroCaption ?? "", { isDemo: true, liveValue: "" }),
            ]
          : []),
        img("avatarImage", "Profile photo", opts.sample.avatarImage),
        text("stallName", "Stall display name", opts.sample.stallName, { isDemo: true }),
        {
          key: "isOpen",
          label: "Stall is open",
          type: "boolean",
          defaultValue: true,
        },
        text("location", "Location", opts.sample.location, { isDemo: true }),
        area("bio", "Short bio", opts.sample.bio, { isDemo: true }),
        text("messageButtonLabel", "Message button", opts.lookbook ? "Message" : "Message seller", {
          isDemo: true,
          liveValue: opts.lookbook ? "Message" : "Message seller",
        }),
        text("shareButtonLabel", "Share button", "Share", { isDemo: true, liveValue: "Share" }),
        {
          key: "socialShape",
          label: "Social icon shape",
          type: "select",
          defaultValue: opts.sample.socialShape,
          options: [
            { label: "Circle", value: "circle" },
            { label: "Square", value: "square" },
            { label: "Plain", value: "plain" },
            { label: "Outline", value: "outline" },
          ],
        },
        {
          key: "socials",
          label: "Social links",
          type: "repeater",
          maxItems: 10,
          isDemo: true,
          defaultValue: opts.sample.socials,
          itemFields: [
            text("slug", "Network slug", "instagram"),
            text("label", "Network label", "Instagram"),
            text("handle", "Handle or URL", "@stall"),
            { key: "bgColor", label: "Background colour", type: "color", defaultValue: "" },
            { key: "fgColor", label: "Logo colour", type: "color", defaultValue: "" },
          ],
        },
      ],
    },
    {
      id: "pinned_item",
      type: "stall_pinned_item",
      zone: "page",
      pages: ["home"],
      label: "Pinned item",
      helpTip: { text: "Shows the items you pin. Pinning comes with Plus (3 items) and Pro (10 items)." },
      supportsToggle: true,
      reorderable: true,
      fields: [
        text("kicker", "Section label", opts.sample.pinnedKicker ?? "Pinned item", { isDemo: true, liveValue: "Pinned item" }),
        img("image", "Item photo", opts.sample.pinnedImage),
        text("title", "Item title", opts.sample.pinnedTitle, { isSample: true }),
        text("meta", "Item subtitle", opts.sample.pinnedMeta, { isSample: true }),
        {
          key: "price",
          label: "Price (£)",
          type: "number",
          defaultValue: opts.sample.pinnedPrice,
          min: 0,
          step: 0.01,
        },
        text("buttonLabel", "Button label", opts.lookbook ? "See in catalogue" : "View item", {
          isDemo: true,
          liveValue: opts.lookbook ? "See in catalogue" : "View item",
        }),
      ],
    },
    {
      id: "media_embed",
      type: "stall_media_embed",
      zone: "page",
      pages: ["home"],
      label: "Music / video embed",
      helpTip: { text: "Embed a Spotify, SoundCloud, or YouTube track or video on your stall." },
      supportsToggle: true,
      defaultEnabled: opts.sample.embedEnabled,
      reorderable: true,
      fields: [
        url("embedUrl", "Spotify, SoundCloud, or YouTube URL", opts.sample.embedUrl, {
          hint: "Paste a track, album, playlist, or video link.",
        }),
        text("previewProviderLabel", "Preview provider label", opts.sample.embedProviderLabel, { isDemo: true }),
        text("previewTitle", "Preview title", opts.sample.embedTitle, { isDemo: true }),
        text("previewArtist", "Preview artist", opts.sample.embedArtist, { isDemo: true }),
        img("previewCover", "Preview cover art", opts.sample.embedCover),
      ],
    },
    {
      id: "catalog",
      type: "stall_catalog",
      zone: "page",
      pages: ["home"],
      label: "Items & categories",
      helpTip: { text: "Edit the catalog heading, category tabs, and sample items." },
      supportsToggle: true,
      reorderable: true,
      fields: [
        text("heading", "Section heading", opts.sample.catalogHeading, { isDemo: true, liveValue: "Items" }),
        ...(opts.lookbook
          ? [
              text("note", "Line under the heading", opts.sample.catalogNote ?? "", {
                isDemo: true,
                liveValue: "Postage is set by the seller.",
              }),
            ]
          : []),
        {
          key: "showCategoryTabs",
          label: "Show category tabs",
          type: "boolean",
          defaultValue: true,
        },
        {
          key: "items",
          label: "Sample items",
          hint: "Shown with a Sample label until you add your first item.",
          type: "repeater",
          maxItems: 24,
          isSample: true,
          defaultValue: opts.sample.items,
          itemFields: [
            text("id", "Item ID", "item-1"),
            text("title", "Item title", "Sample item"),
            { key: "price", label: "Price (£)", type: "number", defaultValue: 20, min: 0, step: 0.01 },
            text("category", "Category", "Tops"),
            img("image", "Photo", opts.sample.pinnedImage),
            { key: "sold", label: "Sold", type: "boolean", defaultValue: false },
            text("size", "Size", ""),
            text("condition", "Condition", ""),
            { key: "postage", label: "Postage (£)", type: "number", defaultValue: opts.sample.pinnedPostage, min: 0, step: 0.01 },
            ...(opts.lookbook
              ? [
                  text("ref", "Reference line", ""),
                  text("tag", "Photo tag", ""),
                  img("altImage", "Second photo", ""),
                ]
              : []),
          ],
        },
      ],
    },
    {
      id: "reviews",
      type: "stall_reviews",
      zone: "page",
      pages: ["home"],
      label: "Buyer reviews",
      hint: "Automatically hidden until your stall receives real verified buyer reviews.",
      helpTip: { text: "Verified buyer reviews appear automatically once buyers leave reviews." },
      supportsToggle: true,
      reorderable: true,
      fields: [text("heading", "Reviews heading", "Buyer reviews", { isDemo: true, liveValue: "Buyer reviews" })],
    },
    {
      id: "share_stall",
      type: "stall_share",
      zone: "page",
      pages: ["home"],
      label: "Share this stall",
      helpTip: { text: "Edit the QR code share card and copy link actions." },
      supportsToggle: true,
      reorderable: true,
      fields: [
        text("heading", "Heading", "Share this stall", { isDemo: true, liveValue: "Share this stall" }),
        text("displayUrl", "Stall link", opts.sample.shareUrl, { isDemo: true }),
        img("qrImage", "QR preview image", opts.sample.qrImage),
        text("downloadLabel", "Download button", "Download QR", { isDemo: true, liveValue: "Download QR" }),
        text("copyLabel", "Copy button", "Copy link", { isDemo: true, liveValue: "Copy link" }),
      ],
    },
    {
      id: "shop_page",
      type: "stall_shop",
      zone: "page",
      pages: ["shop"],
      label: "All products (/shop)",
      helpTip: { text: "Controls the dedicated All products listing page with category filters and sorting." },
      supportsToggle: false,
      reorderable: false,
      fields: [
        text("heading", "Page heading", "Shop all"),
        { key: "showSort", label: "Show sort menu", type: "boolean", defaultValue: true },
        { key: "pageSize", label: "Items per page", type: "number", defaultValue: 24 },
      ],
    },
    {
      ...createNewsletterSection({
        defaultEnabled: false,
        defaultBg: palette.surface,
        defaultTextColor: palette.text,
      }),
      pages: ["home"],
    },
    {
      id: "footer",
      type: "stall_footer",
      zone: "footer",
      pages: ["home", "product"],
      label: "Footer",
      helpTip: { text: "Edit the report stall link and PixeoCommerce badge (removable on Stall Plus and Pro)." },
      supportsToggle: false,
      reorderable: false,
      fields: [
        text("reportLabel", "Report link text", "Report stall", { isDemo: true, liveValue: "Report stall" }),
        {
          key: "hideBranding",
          label: "Hide 'Made with PixeoCommerce' (Plus & Pro)",
          type: "boolean",
          defaultValue: false,
        },
      ],
    },
  ];

  return {
    code: opts.code,
    version: 1,
    name: opts.name,
    description: opts.description,
    minPlan: opts.minPlan ?? "Stall Basic",
    ...(typeof opts.pricePence === "number" ? { pricePence: opts.pricePence } : {}),
    ...(opts.freeOnPlans ? { freeOnPlans: opts.freeOnPlans } : {}),
    stallOnly: true,
    stallSample: opts.sample as unknown as Record<string, unknown>,
    buttonLooks: {
      main: { fill: "accent", text: "accentText", hint: "View item, Add to cart and Checkout." },
      second: { fill: "surface", text: "text", hint: "Message, Share, Download QR and Copy link." },
    },
    supportsReviews: true,
    editorPages: [
      { key: "home", label: "Stall page" },
      { key: "shop", label: "All products" },
      { key: "product", label: "Item page" },
      { key: "cart", label: "Cart drawer" },
    ],
    editableTokens: stallTokens(palette, opts.look),
    brandingSpec: {
      logo: { recommendedSize: "240 × 240 px", maxWidth: 800, maxHeight: 800, maxBytesMb: 5 },
      colorPresets: opts.colorPresets,
    },
    editableSections: sections
      .filter((s) => !(s.id === "newsletter" && STALL_THEMES_WITHOUT_NEWSLETTER.includes(opts.code)))
      .map(withStallBackground),
  };
}
