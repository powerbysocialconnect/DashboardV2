export interface UIStrings {
  // Cart drawer
  shoppingCart: string;
  cartEmptyTitle: string;
  cartEmptyDescription: string;
  continueShopping: string;
  subtotal: string;
  discountCode: string;
  discountCodePlaceholder: string;
  apply: string;
  applying: string;
  remove: string;
  discount: string;
  total: string;
  goToCheckout: string;
  totalBeforeDelivery: string;
  goingToPayment: string;
  defaultVariant: string;
  offSuffix: string;
  /** Shown for a code that only gives free delivery. */
  freeDelivery: string;

  // Search overlay
  searchProducts: string;
  /** Word on the close button of a theme's search panel. */
  close: string;
  /** Labels of the two arrow buttons on a sideways row of results. */
  previous: string;
  next: string;
  searchPlaceholder: string;
  noProductsFoundPrefix: string;
  searchLoading: string;
  searchFailed: string;
  searchRetry: string;
  searchShowMore: string;
  /** "{count}" is replaced by the number of matches. */
  searchResultsCount: string;
  searchResultsCountOne: string;
  suggestions: string;
  defaultSuggestions: string[];

  // Navigation sidebar
  menu: string;
  home: string;
  shopAll: string;
  search: string;
  social: string;
  bag: string;

  // Product / catalog
  soldOut: string;
  addToCart: string;
  noProductsCatalog: string;

  // Wishlist
  wishlist: string;
  addToWishlist: string;
  removeFromWishlist: string;
  savedToWishlist: string;
  wishlistEmptyTitle: string;
  wishlistEmptyDescription: string;

  // Portfolio projects and the contact form question
  work: string;
  allWork: string;
  theProject: string;
  nextProject: string;
  noProjects: string;
  contactNeed: string;
  contactNeedPlaceholder: string;

  // Blog
  blog: string;
  allPosts: string;
  uncategorised: string;
  readPost: string;
  morePosts: string;
  noPosts: string;
  newerPosts: string;
  olderPosts: string;
  /** "{minutes}" is replaced by the reading time. */
  minRead: string;
  /** "{name}" is replaced by the author. */
  byAuthor: string;
  shareThis: string;
  copyLink: string;
  linkCopied: string;
  previewNotice: string;
}

export const DEFAULT_UI_STRINGS: UIStrings = {
  shoppingCart: "Shopping Cart",
  cartEmptyTitle: "Your cart is empty",
  cartEmptyDescription: "Items added to your cart will appear here.",
  continueShopping: "Continue Shopping",
  subtotal: "Subtotal",
  discountCode: "Discount code",
  discountCodePlaceholder: "ENTER CODE",
  apply: "Apply",
  applying: "...",
  remove: "Remove",
  discount: "Discount",
  total: "Total",
  goToCheckout: "Go to Checkout",
  totalBeforeDelivery: "Total before delivery",
  goingToPayment: "Going to payment...",
  defaultVariant: "One Size / Default",
  offSuffix: "OFF",
  freeDelivery: "Free delivery",

  searchProducts: "Search Products",
  close: "Close",
  previous: "Previous",
  next: "Next",
  searchPlaceholder: "TYPE TO SEARCH...",
  noProductsFoundPrefix: "No products found for",
  searchLoading: "Searching...",
  searchFailed: "Search is not working right now.",
  searchRetry: "Try again",
  searchShowMore: "Show more results",
  searchResultsCount: "{count} results",
  searchResultsCountOne: "1 result",
  suggestions: "Suggestions",
  defaultSuggestions: ["Latest Collections", "Accessories", "New Drops", "Essentials"],

  menu: "Menu",
  home: "Home",
  shopAll: "Shop All",
  search: "Search",
  social: "Social",
  bag: "Bag",

  soldOut: "Sold out",
  addToCart: "Add to cart",
  noProductsCatalog: "No products found.",

  wishlist: "Wishlist",
  addToWishlist: "Save to wishlist",
  removeFromWishlist: "Remove from wishlist",
  savedToWishlist: "Saved to wishlist",
  wishlistEmptyTitle: "Your wishlist is empty",
  wishlistEmptyDescription: "Tap the heart on any product to save it here.",

  work: "Work",
  allWork: "All",
  theProject: "The project",
  nextProject: "Next project",
  noProjects: "No projects to show yet.",
  contactNeed: "What do you need?",
  contactNeedPlaceholder: "Choose one (optional)",

  blog: "Blog",
  allPosts: "All posts",
  uncategorised: "Uncategorised",
  readPost: "Read the post",
  morePosts: "More posts",
  noPosts: "No posts yet. Check back soon.",
  newerPosts: "Newer posts",
  olderPosts: "Older posts",
  minRead: "{minutes} min read",
  byAuthor: "By {name}",
  shareThis: "Share this post",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  previewNotice: "Preview. Only you can see this post until you publish it.",
};

export function resolveUIStrings(overrides?: Partial<UIStrings>): UIStrings {
  if (!overrides) return DEFAULT_UI_STRINGS;
  return {
    ...DEFAULT_UI_STRINGS,
    ...overrides,
    defaultSuggestions:
      Array.isArray(overrides.defaultSuggestions) && overrides.defaultSuggestions.length > 0
        ? overrides.defaultSuggestions
        : DEFAULT_UI_STRINGS.defaultSuggestions,
  };
}
