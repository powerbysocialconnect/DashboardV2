/**
 * Owner- and visitor-facing words that change between a shop and a website.
 * WEBSITE_STANDARD.md section 2: a website (site mode) says "website", never "store",
 * and "visitors", never "shoppers". Shops keep "store". Plan names are not touched.
 */
export interface SiteWords {
  /** "website" or "store" */
  site: string;
  /** "Website" or "Store" */
  Site: string;
  /** "visitors" or "shoppers" */
  people: string;
  /** "Visitors" or "Shoppers" */
  People: string;
  /** "visitor" or "shopper", for one person ("A visitor sent this") */
  person: string;
  /** "Website" or "Online Store" (dashboard menu group) */
  navGroup: string;
  /** "shops" or "websites", for "Most ... start with" lines */
  shops: string;
  /** The links most owners add first to their menu */
  menuStarters: string;
  /** Grey example in a button label box */
  buttonExample: string;
  /** Grey example in the picture-with-text button label box */
  imageButtonExample: string;
  /** Grey examples in FAQ question boxes (first row, other rows) */
  faqExamples: [string, string];
  /** Grey examples in the three icon row title boxes */
  iconRowExamples: [string, string, string];
}

const STORE_WORDS: SiteWords = {
  site: "store",
  Site: "Store",
  people: "shoppers",
  People: "Shoppers",
  person: "shopper",
  navGroup: "Online Store",
  shops: "shops",
  menuStarters: "Shop, About and Contact",
  buttonExample: "Shop now",
  imageButtonExample: "Shop now",
  faqExamples: ["How long does delivery take?", "How long does delivery take?"],
  iconRowExamples: ["Free delivery", "Easy returns", "Here to help"],
};

const WEBSITE_WORDS: SiteWords = {
  site: "website",
  Site: "Website",
  people: "visitors",
  People: "Visitors",
  person: "visitor",
  navGroup: "Website",
  shops: "websites",
  menuStarters: "About, Work and Contact",
  buttonExample: "View my work",
  imageButtonExample: "Get in touch",
  faqExamples: ["How long does a project take?", "What do you need from me to start?"],
  iconRowExamples: ["Fast replies", "Clear pricing", "Here to help"],
};

/** A stall is never called a store: "store" is the bigger product. */
export const STALL_WORDS: SiteWords = {
  ...STORE_WORDS,
  site: "stall",
  Site: "Stall",
  people: "buyers",
  People: "Buyers",
  person: "buyer",
  navGroup: "Stall",
  shops: "stalls",
};

export function siteWords(isSiteMode: boolean | null | undefined): SiteWords {
  return isSiteMode ? WEBSITE_WORDS : STORE_WORDS;
}

/**
 * Swaps shop words for website words in a saved text (for example onboarding task
 * titles stored in the database). Shops get the text unchanged.
 */
export function siteText(text: string, isSiteMode: boolean | null | undefined): string {
  if (!isSiteMode || !text) return text;
  return text
    .replace(/\bstorefront\b/g, "website")
    .replace(/\bStorefront\b/g, "Website")
    .replace(/\bstores\b/g, "websites")
    .replace(/\bStores\b/g, "Websites")
    .replace(/\bstore\b/g, "website")
    .replace(/\bStore\b/g, "Website")
    .replace(/\bshoppers\b/g, "visitors")
    .replace(/\bShoppers\b/g, "Visitors")
    .replace(/\bcustomers\b/g, "visitors")
    .replace(/\bCustomers\b/g, "Visitors");
}
