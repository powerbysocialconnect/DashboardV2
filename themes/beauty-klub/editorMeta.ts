/**
 * Beauty Klub editor metadata: which fields a beginner sees (Simple), plain labels and hints,
 * and which settings only matter when another one is on. Every field not listed as simple is
 * Advanced: still editable, just out of the way. At most 6 simple fields per section.
 */
import type {
  EditorPageType,
  EditorZone,
  FieldVisibilityCondition,
  ThemeDefinition,
  ThemeFieldDefinition,
  ThemeSectionDefinition,
} from "@/lib/themes/types";
import { SHARED_TOKEN_LABELS } from "@/lib/themes/editorMetadata";

interface FieldSpec {
  label?: string;
  hint?: string;
  when?: FieldVisibilityCondition;
}

interface SectionSpec {
  label?: string;
  hint?: string;
  zone?: EditorZone;
  pages?: EditorPageType[];
  /** Simple fields, in the order shown. */
  simple: string[];
  fields?: Record<string, FieldSpec>;
}

const ALL_PAGES: EditorPageType[] = ["home", "product", "cart", "contact", "page"];

const ANCHOR: FieldSpec = {
  label: "Jump link name",
  hint: "A short word such as new, without #. A menu link to /#new then scrolls to this part of the page.",
};

/** The product row fields shared by every shelf and by Product Pairings. */
const shelfFields = (): Record<string, FieldSpec> => ({
  title: { label: "Heading" },
  anchorId: ANCHOR,
  viewAllUrl: { label: "Arrow opens" },
  viewAllLabel: { label: "Link name for screen readers", hint: "Read aloud for the arrow button, for example Shop all serums." },
  source: { label: "Which products to show" },
  categoryId: { label: "Category", when: { field: "source", equals: "category" } },
  productIds: { label: "Products I pick", when: { field: "source", equals: "manual" } },
  offset: {
    label: "Skip the first products",
    hint: "Lets two rows show different products from your latest ones.",
    when: { field: "source", equals: "latest" },
  },
  limit: { label: "How many products" },
  cardStyle: { label: "Card look" },
  large: { label: "Big two-line heading" },
});

const SHELF_SIMPLE = ["title", "source", "categoryId", "productIds", "limit", "viewAllUrl"];

const SPECS: Record<string, SectionSpec> = {
  announcement_bar: {
    label: "Announcement bar",
    hint: "A thin strip of news above your header.",
    zone: "header",
    pages: ALL_PAGES,
    simple: ["text", "linkLabel", "linkUrl", "showOn"],
    fields: {
      text: { label: "Message", hint: "One short line." },
      linkLabel: { label: "Link words", hint: "For example Shop now. Leave empty for no link." },
      linkUrl: { label: "Link opens" },
      showOn: { label: "Show on which pages" },
      backgroundColor: { label: "Bar colour", hint: "Leave empty to use your main colour." },
      textColor: { label: "Bar text colour", hint: "Leave empty to use the colour that suits your main colour." },
    },
  },
  header: {
    label: "Header",
    hint: "Your logo, search, account and bag buttons.",
    zone: "header",
    pages: ALL_PAGES,
    simple: ["logoText", "useStoreLogo", "showSearch", "showBag", "showAccount", "showWishlist"],
    fields: {
      logoText: { label: "Store name (when you have no logo)" },
      useStoreLogo: { label: "Use my store logo", hint: "Uses the logo you uploaded, when there is one." },
      showSearch: { label: "Show the search button" },
      showBag: { label: "Show the bag button" },
      showAccount: { label: "Show the account button" },
      showWishlist: { label: "Show the wishlist heart" },
      sticky: { label: "Keep the header in view while scrolling" },
      iconStyle: { label: "Buttons as icons or words" },
      homeLogo: { label: "Logo style on the home page" },
      innerLogo: { label: "Logo style on other pages (desktop)" },
      monogramFirst: { label: "Logo first letter", hint: "Leave empty to use the first letters of your store name." },
      monogramSecond: { label: "Logo second letter" },
      wordmarkText: { label: "Logo words", hint: "Leave empty to use your store name." },
      tagline: { label: "Line under the logo words" },
      highlightColor: { label: "Highlight colour", hint: "Used for links and the highlighted menu item." },
      showShareOnProduct: { label: "Show a share button on product pages (phone)" },
      accountUrl: { label: "Account button opens" },
      homeLabel: { label: "Logo label (screen readers)", hint: "Leave empty to use your store name." },
      searchLabel: { label: "Search button label" },
      bagLabel: { label: "Bag button label" },
      accountLabel: { label: "Account button label" },
      menuLabel: { label: "Menu button label" },
      backLabel: { label: "Back button label" },
      shareLabel: { label: "Share button label" },
      searchPlaceholder: { label: "Words inside the search box" },
      searchInputLabel: { label: "Search box label (screen readers)" },
      searchCloseLabel: { label: "Close search label" },
      searchResultsText: { label: "Number of results text", hint: "{count} is replaced by the number of matches." },
      searchResultsTextOne: { label: "One result text" },
      searchEmptyText: { label: "No results text", hint: "{query} is replaced by what the shopper typed." },
      searchEmptyHint: { label: "No results tip" },
      searchMaxResults: { label: "Most results to show" },
    },
  },
  utility_bar: {
    label: "Small links bar",
    hint: "Small links above the logo on desktop. Off by default because the category menu already has these.",
    zone: "header",
    pages: ALL_PAGES,
    simple: ["links", "rightLabel", "rightUrl"],
    fields: {
      links: { label: "Links on the left" },
      rightLabel: { label: "Link on the right", hint: "For example Sale, when you run one. Leave empty to hide it." },
      rightUrl: { label: "Right link opens" },
    },
  },
  category_nav: {
    label: "Category menu",
    hint: "The menu row under the logo. Links that lead nowhere are hidden on your live store.",
    zone: "header",
    pages: ALL_PAGES,
    simple: ["items", "highlightLast"],
    fields: {
      items: { label: "Menu links" },
      highlightLast: { label: "Highlight the last link" },
      ariaLabel: { label: "Menu label (screen readers)" },
    },
  },
  hero_wordmark: {
    label: "Main banner",
    hint: "Your store name in giant letters with a tilted product photo.",
    simple: ["text", "image", "imageAlt", "textColor"],
    fields: {
      text: { label: "Big words", hint: "Leave empty to use your store name." },
      textColor: { label: "Big words colour" },
      image: { label: "Product photo", hint: "A cut-out photo with a see-through background works best, about 640 x 560 pixels." },
      imageAlt: { label: "Photo description", hint: "Read aloud to people who cannot see the photo." },
      tilt: { label: "Photo tilt (degrees)" },
      offsetY: { label: "Move the photo up or down (pixels)" },
    },
  },
  category_circles: {
    label: "Category circles",
    hint: "A row of round pictures that open your categories.",
    simple: ["source", "items"],
  },
  brand_strip: {
    label: "Brands",
    hint: "A row of brand tiles, each with a logo or words.",
    simple: ["items"],
    fields: {
      items: { label: "Brands", hint: "Each brand has a name, an optional logo and a link." },
      anchorId: ANCHOR,
      ariaLabel: { label: "Row label (screen readers)" },
      borderColor: { label: "Tile outline colour" },
      columns: { label: "Tiles per row (desktop)" },
      displayFont: { label: "Bold font" },
      serifFont: { label: "Classic font" },
      spacedFont: { label: "Spaced capitals font" },
    },
  },
  shelf_new: { label: "Product row: New", hint: "A heading and a row of product cards.", simple: SHELF_SIMPLE, fields: shelfFields() },
  shelf_serums: { label: "Product row: Serums", hint: "A heading and a row of product cards.", simple: SHELF_SIMPLE, fields: shelfFields() },
  shelf_hair: { label: "Product row: Hair", hint: "A heading and a row of product cards.", simple: SHELF_SIMPLE, fields: shelfFields() },
  shelf_body: { label: "Product row: Body", hint: "A heading and a row of product cards.", simple: SHELF_SIMPLE, fields: shelfFields() },
  countdown_banners: {
    label: "Sale banners",
    hint: "Two campaign pictures with a live countdown to the end of a sale.",
    simple: ["items", "caption"],
    fields: {
      items: { label: "Banners", hint: "Each banner has a picture, a link and an end date. No end date means no timer." },
      caption: { label: "Words on the banners" },
      daysLabel: { label: "Word for days" },
      anchorId: ANCHOR,
      ariaLabel: { label: "Row label (screen readers)" },
    },
  },
  wordmark_divider: {
    label: "Store name band",
    hint: "A coloured band with your store name.",
    simple: ["text", "textColor", "bgColor"],
    fields: {
      text: { label: "Words", hint: "Leave empty to use your store name." },
      textColor: { label: "Text colour" },
      bgColor: { label: "Band colour" },
    },
  },
  catalog_cta: {
    label: "Shop button",
    hint: "A centred button, for example to view all products.",
    simple: ["label", "url", "style"],
    fields: { label: { label: "Button words" }, url: { label: "Button opens" }, style: { label: "Button look" } },
  },
  product_card: {
    label: "Product card",
    hint: "How every product card looks, everywhere in your store.",
    pages: ["home", "product"],
    simple: ["showKind", "hideZeroDecimals", "swatches", "sizes"],
    fields: {
      swatches: { label: "Colour dots", hint: "Small colour dots shown on cards that use the dots look." },
      sizes: {
        label: "Size pills for products without options",
        hint: "Comma separated. Products with their own sizes show those instead.",
      },
      showKind: { label: "Show the category name above the product name" },
      hideZeroDecimals: { label: "Show whole prices without .00" },
      saveLabel: { label: "Save button label (screen readers)" },
      swatchesLabel: { label: "Colour dots label (screen readers)" },
    },
  },
  breadcrumb: {
    label: "Product trail",
    hint: "The Home / Category / Product trail above a product (desktop).",
    pages: ["product"],
    simple: ["showCategory", "items"],
    fields: {
      showCategory: { label: "Add the product's category" },
      items: { label: "Extra steps in the middle" },
      homeLabel: { label: "Word for Home" },
      ariaLabel: { label: "Trail label (screen readers)" },
    },
  },
  product_main: {
    label: "Product details",
    hint: "Pictures, name, price and the add to bag button.",
    pages: ["product"],
    simple: ["showBrandLine", "brandLine", "showLowStock", "showWishlist", "showDescription", "addToCartLabel"],
    fields: {
      galleryLayout: { label: "Picture layout" },
      showBrandLine: { label: "Show a brand line above the product name" },
      brandLine: { label: "Brand line", hint: "Leave empty to use your store name.", when: { field: "showBrandLine", equals: true } },
      sizeChip: { label: "Size tag (phone, when the product has no size)", hint: "Leave empty to hide it." },
      formulaLabel: { label: "Option label (when the product has no options)", hint: "Leave empty for no option row." },
      formulaLabelMobile: { label: "Option label on phones" },
      formulaAriaLabel: { label: "Option picker label (screen readers)" },
      inStockLabel: { label: "In stock words" },
      showLowStock: { label: "Show a low stock note", hint: "Uses your real stock numbers." },
      lowStockThreshold: { label: "Show it when this many are left", when: { field: "showLowStock", equals: true } },
      lowStockTemplate: { label: "Low stock words", hint: "{count} is replaced by the number left.", when: { field: "showLowStock", equals: true } },
      soldOutLabel: { label: "Sold out words" },
      showSwatches: { label: "Show colour dots" },
      swatchesAriaLabel: { label: "Colour dots label (screen readers)", when: { field: "showSwatches", equals: true } },
      swatchLabel: { label: "Single dot label (screen readers)", when: { field: "showSwatches", equals: true } },
      addToCartLabel: { label: "Add to bag button words" },
      unavailableLabel: { label: "Unavailable button words" },
      addingLabel: { label: "Words while adding" },
      showWishlist: { label: "Show the save button" },
      saveLabel: { label: "Save button label (screen readers)", when: { field: "showWishlist", equals: true } },
      availabilityLabel: { label: "Availability link words", hint: "Leave empty to hide the link." },
      availabilityUrl: { label: "Availability link opens" },
      showDescription: { label: "Show the description under the button (desktop)" },
      sizeLineLabel: { label: "Size line label" },
      sizeLineValue: { label: "Size line value", hint: "Applies to every product. Leave empty to hide it." },
      prevImageLabel: { label: "Previous picture label (screen readers)" },
      nextImageLabel: { label: "Next picture label (screen readers)" },
      viewImageLabel: { label: "Thumbnail label (screen readers)" },
    },
  },
  product_accordions: {
    label: "Product fold-outs",
    hint: "Fold-out details on phones, such as how to use it.",
    pages: ["product"],
    simple: ["items"],
    fields: { items: { label: "Fold-outs", hint: "Each has a title and text. Pick Product description to use the product's own text." } },
  },
  sticky_buy_bar: {
    label: "Buy bar on phones",
    hint: "An add to bag bar fixed to the bottom of the screen on phones.",
    pages: ["product"],
    simple: ["showOnMobile"],
    fields: {
      showOnMobile: { label: "Keep the bar at the bottom on phones" },
      buttonColor: { label: "Button colour on phones" },
      buttonTextColor: { label: "Button text colour on phones" },
    },
  },
  pairings: {
    label: "Goes well with",
    hint: "A row of other products shown under a product.",
    pages: ["product"],
    simple: SHELF_SIMPLE,
    fields: shelfFields(),
  },
  cart_drawer: {
    label: "Bag",
    hint: "The bag that slides out: your offer bar, products, discount code and total.",
    pages: ["cart"],
    simple: ["title", "emptyText", "promoEnabled", "promoThreshold", "promoReward", "showDiscountCode"],
    fields: {
      title: { label: "Heading" },
      closeLabel: { label: "Close button label" },
      emptyText: { label: "Words when the bag is empty" },
      promoEnabled: { label: "Show an offer progress bar", hint: "Only turn this on for an offer your checkout really applies." },
      promoThreshold: { label: "Offer starts at this total", when: { field: "promoEnabled", equals: true } },
      promoReward: { label: "What the shopper gets", when: { field: "promoEnabled", equals: true } },
      promoTemplate: { label: "Progress words", hint: "{amount} and {reward} are filled in.", when: { field: "promoEnabled", equals: true } },
      promoDoneText: { label: "Words when reached", when: { field: "promoEnabled", equals: true } },
      promoAriaLabel: { label: "Progress bar label (screen readers)", when: { field: "promoEnabled", equals: true } },
      deliveryNote: { label: "Note under the bar", when: { field: "promoEnabled", equals: true } },
      trackColor: { label: "Progress bar colour", when: { field: "promoEnabled", equals: true } },
      showDiscountCode: { label: "Show the discount code box" },
      discountLabel: { label: "Discount code label", when: { field: "showDiscountCode", equals: true } },
      discountPlaceholder: { label: "Words inside the discount box", when: { field: "showDiscountCode", equals: true } },
      discountApplyLabel: { label: "Apply button words", when: { field: "showDiscountCode", equals: true } },
      discountApplyingLabel: { label: "Apply button words while checking", when: { field: "showDiscountCode", equals: true } },
      discountOffSuffix: { label: "Words after the discount amount", hint: "For example 10% OFF.", when: { field: "showDiscountCode", equals: true } },
      discountRemoveLabel: { label: "Remove discount label", when: { field: "showDiscountCode", equals: true } },
      discountLineLabel: { label: "Discount line label", when: { field: "showDiscountCode", equals: true } },
      totalLabel: { label: "Total words (after a discount)" },
      orderNoteLabel: { label: "Order note label", hint: "Shown when order notes are on." },
      orderNotePlaceholder: { label: "Words inside the order note box" },
      orderNoteHint: { label: "Order note tip" },
      orderNoteLeftTemplate: { label: "Letters left words", hint: "{count} is filled in." },
      pairingsEnabled: { label: "Suggest a product in the bag" },
      pairingsTitle: { label: "Suggestion heading", when: { field: "pairingsEnabled", equals: true } },
      pairingProductIds: { label: "Suggested product", when: { field: "pairingsEnabled", equals: true } },
      pairingOffset: { label: "Or use the Nth latest product", when: { field: "pairingsEnabled", equals: true } },
      pairingAddLabel: { label: "Suggestion button words", when: { field: "pairingsEnabled", equals: true } },
      removeLabel: { label: "Remove button label" },
      decreaseLabel: { label: "Less button label (screen readers)" },
      increaseLabel: { label: "More button label (screen readers)" },
      subtotalLabel: { label: "Subtotal words" },
      note: { label: "Note under the subtotal" },
      checkoutLabel: { label: "Checkout button words" },
      previewCheckoutLabel: { label: "Checkout button words in the demo" },
      viewBagLabel: { label: "View bag words" },
    },
  },
  footer: {
    label: "Footer",
    hint: "The bottom of every page: about, links, sign-up and small print.",
    zone: "footer",
    pages: ALL_PAGES,
    simple: ["brandName", "brandDescription", "copyrightText", "showNewsletter", "showWordmark"],
    fields: {
      brandName: { label: "Store name" },
      brandDescription: { label: "Short description" },
      copyrightText: { label: "Small print", hint: "For example your store name and the year." },
      style: { label: "Footer layout" },
      anchorId: ANCHOR,
      bgColor: { label: "Footer colour" },
      textColor: { label: "Footer text colour" },
      menu1Title: { label: "First link column title" },
      menu1Links: { label: "First link column" },
      menu2Title: { label: "Second link column title" },
      menu2Links: { label: "Second link column" },
      menu3Title: { label: "Third link column title" },
      menu3Links: { label: "Third link column" },
      showNewsletter: { label: "Show an email sign-up" },
      newsletterAction: {
        label: "Where sign-ups are sent",
        hint: "The web address of your email tool's sign-up form. Until it is filled in, your live store still shows the sign-up, and a sign-up there only shows your \"no sign-up address\" message (nothing is sent).",
        when: { field: "showNewsletter", equals: true },
      },
      newsletterFieldName: { label: "Email box name", hint: "Your email tool tells you this, for example EMAIL for Mailchimp.", when: { field: "showNewsletter", equals: true } },
      newsletterHeading: { label: "Sign-up heading", hint: "Leave empty to use Get (your store name) news.", when: { field: "showNewsletter", equals: true } },
      emailLabel: { label: "Email box label (screen readers)", when: { field: "showNewsletter", equals: true } },
      newsletterPlaceholder: { label: "Words inside the email box", when: { field: "showNewsletter", equals: true } },
      newsletterButton: { label: "Sign-up button words", when: { field: "showNewsletter", equals: true } },
      newsletterConsent: { label: "Small print under the sign-up", when: { field: "showNewsletter", equals: true } },
      newsletterInvalid: { label: "Message for a wrong email", when: { field: "showNewsletter", equals: true } },
      newsletterPreviewText: { label: "Message in the demo", when: { field: "showNewsletter", equals: true } },
      newsletterClosedText: { label: "Message when no sign-up address is set", when: { field: "showNewsletter", equals: true } },
      showApp: { label: "Show an app card" },
      appText: { label: "App card words", when: { field: "showApp", equals: true } },
      appUrl: { label: "App card opens", hint: "Leave empty to hide the card on your live store.", when: { field: "showApp", equals: true } },
      legalLinks: { label: "Legal links", hint: "For example Privacy Policy and Terms." },
      showCity: { label: "Show a city picker" },
      cityLabel: { label: "City picker label", when: { field: "showCity", equals: true } },
      cityOptions: {
        label: "Cities",
        hint: "Comma separated. The sample list only shows in the demo. Add your own to show the picker on your store.",
        when: { field: "showCity", equals: true },
      },
      socialLinks: { label: "Social media links", hint: "Used when your store settings have none." },
      showWordmark: { label: "Show the giant store name" },
      wordmarkText: { label: "Giant store name words", hint: "Leave empty to use your store name.", when: { field: "showWordmark", equals: true } },
      wordmarkColor: { label: "Giant store name colour", when: { field: "showWordmark", equals: true } },
    },
  },
};

const ITEM_LABELS: Record<string, Record<string, string>> = {
  "utility_bar.links": { label: "Words", url: "Opens" },
  "category_nav.items": { label: "Words", url: "Opens" },
  "breadcrumb.items": { label: "Words", url: "Opens" },
  "footer.legalLinks": { label: "Words", url: "Opens" },
  "footer.socialLinks": { label: "Name", url: "Opens" },
  "footer.menu1Links": { label: "Words", url: "Opens" },
  "footer.menu2Links": { label: "Words", url: "Opens" },
  "footer.menu3Links": { label: "Words", url: "Opens" },
  "brand_strip.items": { text: "Brand name", logo: "Logo picture (optional)", style: "Look of the name", url: "Opens" },
  "countdown_banners.items": { image: "Picture", imageAlt: "Picture description", url: "Opens", endsAt: "Sale ends on" },
  "product_accordions.items": { title: "Title", body: "Text", source: "Where the text comes from", open: "Open at first", enabled: "Show" },
  "product_card.swatches": { color: "Colour" },
};

function applySpec(
  f: ThemeFieldDefinition,
  spec: SectionSpec,
  sectionId: string
): ThemeFieldDefinition {
  const s = spec.fields?.[f.key];
  const level = spec.simple.includes(f.key) ? "simple" : "advanced";
  const next: ThemeFieldDefinition = { ...f };
  if (s?.label) next.label = s.label;
  // Plain words for the accessibility fields: "Row label (screen readers)" -> "Row name for screen readers".
  next.label = next.label.replace(/\s*label \(screen readers\)/i, " name for screen readers").replace(/\s*\(screen readers\)/i, " for screen readers");
  if (s?.hint) {
    next.hint = s.hint;
    delete next.helpText;
  } else if (f.helpText && !f.hint) {
    next.hint = f.helpText;
    delete next.helpText;
  }
  if (!next.level) next.level = level;
  if (s?.when && !next.visibleWhen) next.visibleWhen = s.when;
  const itemLabels = ITEM_LABELS[`${sectionId}.${f.key}`];
  if (itemLabels && f.itemFields) {
    next.itemFields = f.itemFields.map((i) => (itemLabels[i.key] ? { ...i, label: itemLabels[i.key] } : i));
  }
  return next;
}

export function withBeautyKlubEditorMetadata(theme: ThemeDefinition): ThemeDefinition {
  return {
    ...theme,
    editableTokens: theme.editableTokens?.map((t) => ({ ...t, label: SHARED_TOKEN_LABELS[t.key] ?? t.label })),
    editableSections: theme.editableSections.map((section): ThemeSectionDefinition => {
      const spec = SPECS[section.id];
      if (!spec) return section;
      return {
        ...section,
        ...(spec.label ? { label: spec.label } : {}),
        ...(spec.hint && !section.hint ? { hint: spec.hint } : {}),
        ...(spec.zone && !section.zone ? { zone: spec.zone } : {}),
        ...(spec.pages && !section.pages ? { pages: spec.pages } : {}),
        fields: section.fields.map((f) => applySpec(f, spec, section.id)),
      };
    }),
  };
}
