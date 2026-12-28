/**
 * PixeoCommerce — Reusable Section Schema Builders
 *
 * Instead of redefining the same section shapes in every theme definition,
 * use these builders. They return typed ThemeSectionDefinition objects
 * with sensible defaults. Pass overrides for theme-specific customization.
 *
 * Usage:
 *   import { createHeroSection } from "@/lib/themes/sectionBuilders";
 *   const hero = createHeroSection({ defaultHeading: "Welcome" });
 */

import type { ThemeFieldDefinition, ThemeFieldOption, ThemeSectionDefinition } from "./types";

type SectionOverrides = Partial<
  Pick<ThemeSectionDefinition, "description" | "supportsToggle" | "defaultEnabled">
> & {
  extraFields?: ThemeFieldDefinition[];
  variants?: ThemeFieldOption[];
  defaultVariant?: string;
};

function mergeFields(
  base: ThemeFieldDefinition[],
  extra?: ThemeFieldDefinition[],
  variants?: ThemeFieldOption[],
  defaultVariant?: string
): ThemeFieldDefinition[] {
  const withVariant: ThemeFieldDefinition[] =
    variants && variants.length > 0
      ? [
          {
            key: "variant",
            label: "Layout style",
            type: "select",
            defaultValue: defaultVariant ?? variants[0].value,
            options: variants,
          },
          ...base,
        ]
      : base;

  if (!extra || extra.length === 0) return withVariant;
  const baseKeys = new Set(withVariant.map((f) => f.key));
  const deduped = extra.filter((f) => !baseKeys.has(f.key));
  return [...withVariant, ...deduped];
}

// ─── Announcement Bar ────────────────────────────────────────────────────────

export function createAnnouncementBarSection(
  opts: {
    defaultText?: string;
    defaultLinkLabel?: string;
    defaultLinkUrl?: string;
    defaultBg?: string;
    defaultTextColor?: string;
    marquee?: boolean;
    marqueeDefault?: boolean;
    marqueeSecondText?: string;
    /** A website theme: the examples talk about a website, not a shop. */
    website?: boolean;
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  return {
    id: "announcement_bar",
    type: "announcement_bar",
    label: "Announcement Bar",
    description: opts.description ?? "Top-of-page promotional strip",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        {
          key: "text",
          label: "Announcement Text",
          type: "text",
          maxLength: 120,
          defaultValue: opts.defaultText ?? "",
          placeholder: opts.website ? "e.g. Booking new projects for spring" : "e.g. Free UK delivery this weekend",
        },
        {
          key: "linkLabel",
          label: "Link Text",
          type: "text",
          maxLength: 30,
          defaultValue: opts.defaultLinkLabel ?? "",
          placeholder: opts.website ? "e.g. Get in touch" : "e.g. Shop now",
        },
        {
          key: "linkUrl",
          label: "Link URL",
          type: "url",
          defaultValue: opts.defaultLinkUrl ?? "",
          placeholder: opts.website ? "/contact" : "/collections/all",
        },
        {
          key: "backgroundColor",
          label: "Bar Background",
          type: "color",
          defaultValue: opts.defaultBg ?? "",
          helpText: "Leave empty to use theme accent color",
        },
        {
          key: "textColor",
          label: "Bar Text Color",
          type: "color",
          defaultValue: opts.defaultTextColor ?? "",
          helpText: "Leave empty to use theme accent text color",
        },
        ...(opts.marquee
          ? ([
              { key: "marquee", label: "Scrolling Marquee", type: "boolean", defaultValue: opts.marqueeDefault ?? false, helpText: "Scroll the announcement text across the bar." },
              { key: "marqueeSecondText", label: "Second Marquee Message", type: "text", maxLength: 120, defaultValue: opts.marqueeSecondText ?? "" },
            ] as ThemeFieldDefinition[])
          : []),
      ],
      opts.extraFields
    ),
  };
}

// ─── Header ──────────────────────────────────────────────────────────────────

export function createHeaderSection(
  opts: {
    defaultLogoText?: string;
    defaultSticky?: boolean;
    /** Adds the "Show wishlist" toggle (themes with supportsWishlist). */
    wishlist?: boolean;
    /** Adds the account icon fields (shopping themes). */
    account?: boolean;
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  return {
    id: "header",
    type: "header",
    label: "Header / Navigation",
    description: opts.description ?? "Logo, navigation links, and cart icon",
    supportsToggle: opts.supportsToggle ?? false,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        { key: "logoText", label: "Logo Text (if no image)", type: "text", defaultValue: opts.defaultLogoText ?? "STORE", placeholder: "STORE NAME" },
        { key: "sticky", label: "Sticky Header", type: "boolean", defaultValue: opts.defaultSticky ?? true },
        {
          key: "iconStyle",
          label: "Action Style",
          type: "select",
          defaultValue: "icons",
          options: [
            { label: "Icons", value: "icons" },
            { label: "Text Labels", value: "text" },
          ],
        },
        ...(opts.wishlist
          ? [{ key: "showWishlist", label: "Show wishlist", type: "boolean" as const, defaultValue: true }]
          : []),
        ...(opts.account ? accountFields() : []),
      ],
      opts.extraFields
    ),
  };
}

/** The header account icon: on by default, opens the buyer account unless the owner sets a link. */
export function accountFields(): ThemeFieldDefinition[] {
  return [
    { key: "showAccount", label: "Show account icon", type: "boolean", defaultValue: true },
    { key: "accountLabel", label: "Account icon label", type: "text", defaultValue: "My account" },
    { key: "accountLink", label: "Account link (empty opens the buyer account)", type: "url", defaultValue: "" },
  ];
}

// ─── Hero Banner ─────────────────────────────────────────────────────────────

export function createHeroSection(
  opts: {
    defaultHeading?: string;
    defaultSubheading?: string;
    defaultCtaLabel?: string;
    defaultCtaLink?: string;
    defaultEyebrow?: string;
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  return {
    id: "hero",
    type: "hero",
    label: "Hero Banner",
    description: opts.description ?? "Full-width hero image with optional overlay text",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        { key: "desktopImage", label: "Desktop Hero Image", type: "image", helpText: "Recommended: 1920×800px landscape" },
        { key: "mobileImage", label: "Mobile Hero Image (optional)", type: "image", helpText: "Recommended: 1080×1350px portrait (4:5)" },
        { key: "eyebrow", label: "Eyebrow Text", type: "text", defaultValue: opts.defaultEyebrow ?? "", placeholder: "e.g. THE COLLECTION" },
        { key: "overlayHeading", label: "Overlay Heading", type: "text", defaultValue: opts.defaultHeading ?? "", placeholder: "e.g. New Collection" },
        { key: "overlaySubheading", label: "Overlay Subheading", type: "text", defaultValue: opts.defaultSubheading ?? "", placeholder: "e.g. Discover our latest arrivals" },
        { key: "ctaLabel", label: "Button Label", type: "text", buttonColour: true, defaultValue: opts.defaultCtaLabel ?? "Shop Now" },
        { key: "ctaLink", label: "Button Link", type: "url", defaultValue: opts.defaultCtaLink ?? "/collections/all" },
        { key: "insetImage", label: "Inset Image (optional)", type: "image", helpText: "Second smaller image shown on the framed layout" },
        {
          key: "imageShape",
          label: "Framed Image Shape",
          type: "select",
          defaultValue: "landscape",
          options: [
            { label: "Landscape", value: "landscape" },
            { label: "Portrait", value: "portrait" },
          ],
        },
        { key: "panelColor", label: "Panel Background Color", type: "color", defaultValue: "" },
        {
          key: "imageSide",
          label: "Image Side (Split Layouts)",
          type: "select",
          defaultValue: "right",
          options: [
            { label: "Right", value: "right" },
            { label: "Left", value: "left" },
          ],
        },
        {
          key: "splitRatio",
          label: "Split Ratio",
          type: "select",
          defaultValue: "50/50",
          options: [
            { label: "50 / 50", value: "50/50" },
            { label: "40 / 60", value: "40/60" },
          ],
        },
        {
          key: "cardPosition",
          label: "Overlay Card Position",
          type: "select",
          defaultValue: "left",
          options: [
            { label: "Bottom Left", value: "left" },
            { label: "Bottom Right", value: "right" },
          ],
        },
        { key: "cardColor", label: "Overlay Card Color", type: "color", defaultValue: "" },
        {
          key: "overlayPosition", label: "Text Position", type: "select", defaultValue: "center",
          options: [
            { label: "Left", value: "left" },
            { label: "Center", value: "center" },
            { label: "Right", value: "right" },
          ],
        },
      ],
      opts.extraFields,
      opts.variants,
      opts.defaultVariant
    ),
  };
}

// ─── Brand Statement ─────────────────────────────────────────────────────────

export function createBrandStatementSection(
  opts: {
    defaultHeading?: string;
    defaultBody?: string;
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  return {
    id: "brand_statement",
    type: "brand_statement",
    label: "Brand Statement",
    description: opts.description ?? "Centered quote or tagline section",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        { key: "heading", label: "Heading / Quote", type: "textarea", defaultValue: opts.defaultHeading ?? "" },
        { key: "body", label: "Body Text", type: "textarea", defaultValue: opts.defaultBody ?? "" },
      ],
      opts.extraFields
    ),
  };
}

// ─── Service Features ────────────────────────────────────────────────────────

export function createServiceFeaturesSection(
  opts: {
    defaults?: { title: string; subtitle: string }[];
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  const defaults = opts.defaults ?? [
    { title: "Free Shipping", subtitle: "On qualifying orders" },
    { title: "Easy Returns", subtitle: "Hassle-free support" },
    { title: "100% Organic", subtitle: "Natural ingredients only" },
    { title: "Secure Payment", subtitle: "100% secure checkout" },
  ];

  return {
    id: "service_features",
    type: "service_features",
    label: "Service Features",
    description: opts.description ?? "Icon grid highlighting key selling points",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        {
          key: "style",
          label: "Display Style",
          type: "select",
          defaultValue: "icons",
          options: [
            { label: "Icon Grid", value: "icons" },
            { label: "Text Strip", value: "strip" },
          ],
        },
        { key: "stripBgColor", label: "Strip Background Color", type: "color", defaultValue: "" },
        { key: "separator", label: "Strip Separator", type: "text", defaultValue: "/" },
        {
          key: "items",
          label: "Feature Items",
          type: "repeater",
          maxItems: 8,
          defaultValue: defaults.map((d) => ({ title: d.title, subtitle: d.subtitle, icon: "" })),
          itemFields: [
            { key: "title", label: "Title", type: "text" },
            { key: "subtitle", label: "Subtitle", type: "text" },
            { key: "icon", label: "Icon Image (optional)", type: "image" },
          ],
        },
      ],
      opts.extraFields
    ),
  };
}

// ─── Logo Cloud / Press ──────────────────────────────────────────────────────

export function createLogoCloudSection(
  opts: {
    defaultHeading?: string;
    defaultLogos?: { name: string; image: string }[];
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  const defaults = opts.defaultLogos ?? [];

  return {
    id: "logo_cloud",
    type: "logo_cloud",
    label: "Press / As Seen In",
    description: opts.description ?? "Row of publication or brand logos",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        { key: "heading", label: "Section Heading", type: "text", defaultValue: opts.defaultHeading ?? "As Seen In" },
        {
          key: "logos",
          label: "Logos",
          type: "repeater",
          maxItems: 10,
          defaultValue: defaults,
          itemFields: [
            { key: "name", label: "Brand Name", type: "text" },
            { key: "image", label: "Logo Image (optional)", type: "image" },
          ],
        },
      ],
      opts.extraFields
    ),
  };
}

// ─── Promo Tiles ─────────────────────────────────────────────────────────────

export function createPromoTilesSection(
  opts: {
    defaultTiles?: { image: string; title: string; buttonLabel: string; buttonLink: string }[];
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  const defaults = opts.defaultTiles ?? [
    { image: "", title: "Collection 1", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
    { image: "", title: "Collection 2", buttonLabel: "Shop Now", buttonLink: "/collections/all" },
  ];

  return {
    id: "collection_promo",
    type: "collection_promo",
    label: "Promo Tiles",
    description: opts.description ?? "Side-by-side promotional image cards",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        {
          key: "tiles",
          label: "Promo Tiles",
          type: "repeater",
          maxItems: 6,
          defaultValue: defaults,
          itemFields: [
            { key: "categoryId", label: "Category", type: "category_pick" },
            { key: "image", label: "Tile Image", type: "image" },
            { key: "title", label: "Title", type: "text" },
            { key: "buttonLabel", label: "Button Label", type: "text", buttonColour: true },
            { key: "buttonLink", label: "Button Link", type: "url" },
          ],
        },
      ],
      opts.extraFields
    ),
  };
}

// ─── Featured Products ───────────────────────────────────────────────────────

export function createFeaturedProductsSection(
  opts: {
    defaultHeading?: string;
    defaultCtaLabel?: string;
    defaultCtaLink?: string;
    defaultLimit?: number;
    defaultColumns?: string;
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  return {
    id: "featured_products",
    type: "featured_products",
    label: "Featured Products",
    description: opts.description ?? "Product grid with heading and archive link",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        { key: "heading", label: "Section Heading", type: "text", defaultValue: opts.defaultHeading ?? "Featured Products" },
        {
          key: "sourceType",
          label: "Product Source",
          type: "select",
          defaultValue: "latest",
          options: [
            { label: "Latest Products", value: "latest" },
            { label: "Specific Category", value: "category" },
            { label: "Manual Selection", value: "manual" },
          ],
          helpText: "Choose how products are selected for this section.",
        },
        {
          key: "categoryId",
          label: "Selected Category",
          type: "category_pick",
          helpText: "Pick a category or leave empty to show all products.",
        },
        {
          key: "productIds",
          label: "Manual Products",
          type: "product_multi",
          defaultValue: [],
          helpText: "Used when Product Source is Manual Selection.",
        },
        {
          key: "hideSoldOut",
          label: "Hide sold-out products",
          type: "boolean",
          defaultValue: false,
        },
        {
          key: "sortBy",
          label: "Sort Order",
          type: "select",
          defaultValue: "newest",
          options: [
            { label: "Newest First", value: "newest" },
            { label: "Oldest First", value: "oldest" },
            { label: "Price: Low to High", value: "price_asc" },
            { label: "Price: High to Low", value: "price_desc" },
            { label: "Name: A to Z", value: "name_asc" },
          ],
        },
        { key: "ctaLabel", label: "Archive Link Text", type: "text", defaultValue: opts.defaultCtaLabel ?? "View All" },
        { key: "ctaLink", label: "Archive Link URL", type: "url", defaultValue: opts.defaultCtaLink ?? "/collections/all" },
        { key: "limit", label: "Number of Products", type: "number", defaultValue: opts.defaultLimit ?? 8, min: 1, max: 24 },
        {
          key: "columns", label: "Grid Columns", type: "select", defaultValue: opts.defaultColumns ?? "4",
          options: [
            { label: "2 Columns", value: "2" },
            { label: "3 Columns", value: "3" },
            { label: "4 Columns", value: "4" },
          ],
        },
        { key: "showQuickAdd", label: "Show Quick Add Button", type: "boolean", defaultValue: false },
        { key: "showSaleBadge", label: "Show Sale Badge", type: "boolean", defaultValue: true },
      ],
      opts.extraFields,
      opts.variants,
      opts.defaultVariant
    ),
  };
}

// ─── Category Grid ───────────────────────────────────────────────────────────

export function createCategoryGridSection(
  opts: {
    defaultHeading?: string;
    defaultColumns?: string;
    defaultShape?: "landscape" | "square" | "portrait";
    defaultCtaLabel?: string;
    defaultCtaLink?: string;
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  return {
    id: "category_grid",
    type: "category_grid",
    label: "Category Grid",
    description: opts.description ?? "Grid of store categories",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        { key: "heading", label: "Section Heading", type: "text", defaultValue: opts.defaultHeading ?? "Shop by Category" },
        {
          key: "source",
          label: "Category Source",
          type: "select",
          defaultValue: "all",
          options: [
            { label: "All Categories", value: "all" },
            { label: "Selected Categories", value: "manual" },
          ],
        },
        {
          key: "categoryIds",
          label: "Selected Categories",
          type: "category_list",
          maxItems: 8,
          defaultValue: [],
          visibleWhen: { field: "source", equals: "manual" },
          helpText: "Pick the categories to show and drag to set their order.",
        },
        {
          key: "columns",
          label: "Grid Columns",
          type: "select",
          defaultValue: opts.defaultColumns ?? "3",
          options: [
            { label: "2 Columns", value: "2" },
            { label: "3 Columns", value: "3" },
            { label: "4 Columns", value: "4" },
          ],
        },
        {
          key: "shape",
          label: "Card Shape",
          type: "select",
          defaultValue: opts.defaultShape ?? "landscape",
          options: [
            { label: "Landscape (4:3)", value: "landscape" },
            { label: "Square (1:1)", value: "square" },
            { label: "Portrait (3:4)", value: "portrait" },
          ],
        },
        { key: "ctaLabel", label: "Archive Link Text", type: "text", defaultValue: opts.defaultCtaLabel ?? "" },
        { key: "ctaLink", label: "Archive Link URL", type: "url", defaultValue: opts.defaultCtaLink ?? "/collections/all" },
      ],
      opts.extraFields,
      opts.variants,
      opts.defaultVariant
    ),
  };
}

// ─── Newsletter ──────────────────────────────────────────────────────────────

export function createNewsletterSection(
  opts: {
    defaultHeading?: string;
    defaultSubheading?: string;
    defaultButtonLabel?: string;
    defaultBg?: string;
    defaultTextColor?: string;
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  return {
    id: "newsletter",
    type: "newsletter",
    label: "Newsletter",
    description: opts.description ?? "Email signup section",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        { key: "heading", label: "Heading", type: "text", defaultValue: opts.defaultHeading ?? "Stay in touch" },
        { key: "subheading", label: "Subheading", type: "textarea", defaultValue: opts.defaultSubheading ?? "Sign up for our newsletter." },
        { key: "buttonLabel", label: "Button Text", type: "text", buttonColour: true, defaultValue: opts.defaultButtonLabel ?? "Subscribe" },
        {
          key: "consentText",
          label: "Privacy consent line",
          type: "text",
          defaultValue: "",
          placeholder: "By signing up, you agree to receive email updates. You can ask to be removed at any time.",
          helpText: "Shown below the sign-up box and recorded with each sign-up.",
        },
        {
          key: "newsletterAction",
          label: "Newsletter Form Action URL",
          type: "url",
          placeholder: "https://...",
          helpText:
            "Optional. Sign-ups always save to your Subscribers list. Add an HTTPS form link here only if you also want to forward them to an outside email tool.",
        },
        {
          key: "newsletterFieldName",
          label: "Newsletter Email Field Name",
          type: "text",
          defaultValue: "email",
          placeholder: "email",
          helpText: "Name expected by the sign-up endpoint, commonly email.",
        },
        { key: "backgroundColor", label: "Background Color", type: "color", defaultValue: opts.defaultBg ?? "#1A1A1A" },
        { key: "textColor", label: "Text Color", type: "color", defaultValue: opts.defaultTextColor ?? "#FFFFFF" },
      ],
      opts.extraFields,
      opts.variants,
      opts.defaultVariant
    ),
  };
}

// ─── Social Gallery ──────────────────────────────────────────────────────────

export function createSocialGallerySection(
  opts: {
    defaultHeading?: string;
    defaultHandle?: string;
    imageCount?: number;
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  const imageCount = opts.imageCount ?? 6;
  const images: ThemeFieldDefinition[] = Array.from({ length: imageCount }, (_, i) => ({
    key: `image${i + 1}`,
    label: `Image ${i + 1}`,
    type: "image" as const,
  }));

  return {
    id: "social_gallery",
    type: "social_grid",
    label: "Social Gallery / Follow Us",
    description: opts.description ?? "Instagram-style image grid with follow link",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        { key: "heading", label: "Heading", type: "text", defaultValue: opts.defaultHeading ?? "Follow Us" },
        { key: "instagramHandle", label: "Instagram Handle", type: "text", defaultValue: opts.defaultHandle ?? "@yourhandle", placeholder: "@yourhandle" },
        ...images,
      ],
      opts.extraFields
    ),
  };
}

// ─── Footer ──────────────────────────────────────────────────────────────────

export function createFooterSection(
  opts: {
    defaultBrandName?: string;
    defaultBrandDescription?: string;
    defaultCopyright?: string;
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  return {
    id: "footer",
    type: "footer",
    label: "Footer",
    description: opts.description ?? "Bottom section with brand info, links, and legal",
    supportsToggle: opts.supportsToggle ?? false,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        { key: "brandName", label: "Brand Name", type: "text", defaultValue: opts.defaultBrandName ?? "" },
        { key: "brandDescription", label: "Brand Description", type: "textarea", defaultValue: opts.defaultBrandDescription ?? "" },
        { key: "copyrightText", label: "Copyright Text", type: "text", defaultValue: opts.defaultCopyright ?? "" },
        {
          key: "style",
          label: "Footer Style",
          type: "select",
          defaultValue: "full",
          options: [
            { label: "Full", value: "full" },
            { label: "Columns", value: "columns" },
            { label: "Minimal", value: "minimal" },
          ],
        },
      ],
      opts.extraFields
    ),
  };
}


// ─── Promotional Banner ──────────────────────────────────────────────────────

export function createPromotionalBannerSection(
  opts: {
    defaultHeading?: string;
    defaultSubheading?: string;
    defaultCtaLabel?: string;
    defaultCtaLink?: string;
    defaultImage?: string;
    defaultPanelColor?: string;
    defaultImageWidth?: "half" | "narrow" | "wide";
    defaultImageSide?: "left" | "right";
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  return {
    id: "promotional_banner",
    type: "promotional_banner",
    label: "Promotional Banner",
    description: opts.description ?? "Panel with heading, text, button and image",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? true,
    fields: mergeFields(
      [
        { key: "heading", label: "Heading", type: "text", defaultValue: opts.defaultHeading ?? "" },
        { key: "description", label: "Text", type: "textarea", defaultValue: opts.defaultSubheading ?? "" },
        { key: "buttonLabel", label: "Button Label", type: "text", buttonColour: true, defaultValue: opts.defaultCtaLabel ?? "" },
        { key: "buttonLink", label: "Button Link", type: "url", defaultValue: opts.defaultCtaLink ?? "/collections/all" },
        { key: "image", label: "Image", type: "image", defaultValue: opts.defaultImage ?? "" },
        {
          key: "imageSide",
          label: "Image Side",
          type: "select",
          defaultValue: opts.defaultImageSide ?? "right",
          options: [
            { label: "Right", value: "right" },
            { label: "Left", value: "left" },
          ],
        },
        {
          key: "imageWidth",
          label: "Image Width",
          type: "select",
          defaultValue: opts.defaultImageWidth ?? "half",
          options: [
            { label: "Half", value: "half" },
            { label: "Narrow (one third)", value: "narrow" },
            { label: "Wide (three fifths)", value: "wide" },
          ],
        },
        { key: "panelColor", label: "Panel Background Color", type: "color", defaultValue: opts.defaultPanelColor ?? "" },
      ],
      opts.extraFields,
      opts.variants,
      opts.defaultVariant
    ),
  };
}

// ─── Testimonials ────────────────────────────────────────────────────────────

export function createTestimonialsSection(
  opts: {
    defaultHeading?: string;
    defaultItems?: { quote: string; name: string; role?: string }[];
  } & SectionOverrides = {}
): ThemeSectionDefinition {
  return {
    id: "testimonials",
    type: "testimonials",
    label: "Testimonials",
    description: opts.description ?? "Customer quotes typed by the merchant (no star ratings)",
    supportsToggle: opts.supportsToggle ?? true,
    defaultEnabled: opts.defaultEnabled ?? false,
    fields: mergeFields(
      [
        { key: "heading", label: "Heading", type: "text", defaultValue: opts.defaultHeading ?? "" },
        {
          key: "items",
          label: "Quotes",
          type: "repeater",
          maxItems: 6,
          defaultValue: opts.defaultItems ?? [],
          itemFields: [
            { key: "quote", label: "Quote", type: "textarea" },
            { key: "name", label: "Name", type: "text" },
            { key: "role", label: "Role / Detail (optional)", type: "text" },
          ],
        },
      ],
      opts.extraFields,
      opts.variants,
      opts.defaultVariant
    ),
  };
}

// ─── Category Tile Item Fields (shared kit) ──────────────────────────────────

/**
 * Standard repeater `itemFields` for a category tile (e.g. "What are you looking for?").
 * Picking a category fills in title, photo and link automatically; title and photo stay
 * editable overrides with "Use category name" / "Use category photo" reset buttons.
 * Old saved tiles with only `link` keep working with no data migration.
 */
export function createCategoryTileItemFields(opts?: {
  includeSubtitle?: boolean;
  includeBadge?: boolean;
  extraFields?: ThemeFieldDefinition[];
}): ThemeFieldDefinition[] {
  const fields: ThemeFieldDefinition[] = [
    {
      key: "categoryId",
      label: "Category",
      type: "category_pick",
      defaultValue: "",
      hint: "Title, photo and link fill in from the category.",
    },
    {
      key: "title",
      label: "Title (optional override)",
      type: "text",
      defaultValue: "",
      placeholder: "Uses category name",
    },
    {
      key: "image",
      label: "Photo (optional override)",
      type: "image",
      defaultValue: "",
      hint: "Uses category photo when left empty.",
    },
    ...(opts?.includeSubtitle
      ? [{ key: "subtitle", label: "Subtitle", type: "text" as const, defaultValue: "" }]
      : []),
    ...(opts?.includeBadge
      ? [{ key: "badge", label: "Badge", type: "text" as const, defaultValue: "" }]
      : []),
    {
      key: "link",
      label: "Custom link (when no category picked)",
      type: "url",
      level: "advanced",
      defaultValue: "",
      placeholder: "/collections/all",
    },
  ];
  if (opts?.extraFields && opts.extraFields.length > 0) {
    const seen = new Set(fields.map((f) => f.key));
    for (const f of opts.extraFields) {
      if (!seen.has(f.key)) fields.push(f);
    }
  }
  return fields;
}

// ─── Theme-level default overrides ───────────────────────────────────────────

/**
 * Returns a copy of a section where selected fields get a different default
 * value (and optionally different select options). Lets a theme keep the shared
 * builder's field list but start from its own look.
 */
export function withFieldDefaults(
  section: ThemeSectionDefinition,
  defaults: Record<string, unknown>,
  options: Record<string, ThemeFieldOption[]> = {}
): ThemeSectionDefinition {
  return {
    ...section,
    fields: section.fields.map((field) => {
      const hasDefault = Object.prototype.hasOwnProperty.call(defaults, field.key);
      const opts = options[field.key];
      if (!hasDefault && !opts) return field;
      return {
        ...field,
        ...(hasDefault ? { defaultValue: defaults[field.key] } : {}),
        ...(opts ? { options: opts } : {}),
      };
    }),
  };
}
