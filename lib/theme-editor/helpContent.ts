export const THEME_EDITOR_GLOSSARY = {
  Section: "Part of the page",
  Block: "Item",
  "Repeater item": "Item",
  Template: "Page type",
  Anchor: "Jump link",
  "Anchor ID": "Jump link",
  Slug: "Web address",
  Handle: "Web address",
  Token: "Theme colour or font",
  Collection: "Category",
} as const;

export type ThemeEditorHelpKey =
  | "section.announcement_bar"
  | "section.header"
  | "section.hero"
  | "section.brand_statement"
  | "section.service_features"
  | "section.logo_cloud"
  | "section.promo_tiles"
  | "section.featured_products"
  | "section.category_grid"
  | "section.newsletter"
  | "section.social_gallery"
  | "section.footer"
  | "section.promotional_banner"
  | "section.testimonials"
  | "panel.theme_settings";

export interface ThemeEditorHelpContent {
  title: string;
  text: string;
}

export const THEME_EDITOR_HELP: Record<ThemeEditorHelpKey, ThemeEditorHelpContent> = {
  "section.announcement_bar": {
    title: "Announcement bar",
    text: "Share a short store update, such as a delivery notice. Leave it off when you have nothing current to announce.",
  },
  "section.header": {
    title: "Header",
    text: "This is the top of every store page. Add your logo and choose which shopping shortcuts customers see.",
  },
  "section.hero": {
    title: "Hero banner",
    text: "This is the large image and message near the top of your home page. Use a clear photo and one main button.",
  },
  "section.brand_statement": {
    title: "Brand statement",
    text: "Tell shoppers what makes your store special in a few simple words.",
  },
  "section.service_features": {
    title: "Store benefits",
    text: "Highlight real things customers can expect, such as your returns policy or dispatch times.",
  },
  "section.logo_cloud": {
    title: "Brand logos",
    text: "Show logos for brands you actually sell or work with. Hide this part if you have none to add.",
  },
  "section.promo_tiles": {
    title: "Promotion tiles",
    text: "Add image links to real categories or offers. Check that each link opens the right page.",
  },
  "section.featured_products": {
    title: "Featured products",
    text: "Choose products to put in the spotlight. Keep the list focused so shoppers can scan it easily.",
  },
  "section.category_grid": {
    title: "Category circles",
    text: "These round pictures help shoppers browse your categories. Each one should open its matching category page.",
  },
  "section.newsletter": {
    title: "Email sign-up",
    text: "Invite shoppers to hear from you by email. Turn this off if you are not ready to collect sign-ups.",
  },
  "section.social_gallery": {
    title: "Social photos",
    text: "Share recent photos from your social account. Use images you have permission to show.",
  },
  "section.footer": {
    title: "Footer",
    text: "The footer sits at the bottom of your store. Add useful page links and accurate contact details.",
  },
  "section.promotional_banner": {
    title: "Offer banner",
    text: "Use this for a current offer only. Make sure the offer is real and the button goes to the right page.",
  },
  "section.testimonials": {
    title: "Customer quotes",
    text: "Show genuine customer feedback only, and make sure you have permission to share it.",
  },
  "panel.theme_settings": {
    title: "Theme settings",
    text: "These choices affect the look of your whole store, including its colours and fonts.",
  },
};

export function getThemeEditorHelp(key: string): ThemeEditorHelpContent | undefined {
  return Object.prototype.hasOwnProperty.call(THEME_EDITOR_HELP, key)
    ? THEME_EDITOR_HELP[key as ThemeEditorHelpKey]
    : undefined;
}

export function toOwnerFacingTerm(term: string): string {
  return THEME_EDITOR_GLOSSARY[term as keyof typeof THEME_EDITOR_GLOSSARY] ?? term;
}
