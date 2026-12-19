export interface SetupStep {
  key: string;
  title: string;
  hint: string;
  href: string;
  cta: string;
  done: boolean;
  /** Optional small text link under the hint. */
  secondary?: { label: string; href: string };
}

/** The five steps, in order. Each is ticked from real store data, never by hand. */
export function buildSetupSteps(input: {
  productCount: number;
  hasLogo: boolean;
  pageCount: number;
  menuItemCount: number;
  paymentsConnected: boolean;
  hasShipping: boolean;
  hasDomain: boolean;
  isLive: boolean;
}): SetupStep[] {
  return [
    {
      key: "product",
      title: "Add your first product",
      hint: "A photo, a name and a price is enough to start.",
      href: input.productCount > 0 ? "/dashboard/products" : "/dashboard/products/new",
      cta: input.productCount > 0 ? "See products" : "Add a product",
      done: input.productCount > 0,
      secondary: { label: "Moving from another shop? Import your products", href: "/dashboard/import" },
    },
    {
      key: "brand",
      title: "Add your logo and pick a look",
      hint: "Upload a logo, then choose how your store looks.",
      href: input.hasLogo ? "/dashboard/theme" : "/dashboard/settings/brand",
      cta: input.hasLogo ? "Customise your store" : "Add your logo",
      done: input.hasLogo,
    },
    {
      key: "pages",
      title: "Add pages and a menu",
      hint: "About, Contact and a menu so customers can find them.",
      href: input.pageCount > 0 ? "/dashboard/navigation" : "/dashboard/pages/new",
      cta: input.pageCount > 0 ? "Set up your menu" : "Create a page",
      done: input.pageCount > 0 && input.menuItemCount > 0,
    },
    {
      key: "payments",
      title: "Get paid and set postage",
      hint: "Connect payments, then say what postage costs.",
      href: input.paymentsConnected ? "/dashboard/shipping" : "/dashboard/settings#payments",
      cta: input.paymentsConnected ? "Set postage" : "Connect payments",
      done: input.paymentsConnected && input.hasShipping,
    },
    {
      key: "live",
      title: "Add your web address and open your store",
      hint: "Connect your own address, then take the store password off.",
      href: "/dashboard/domain",
      cta: "Go live",
      done: input.hasDomain && input.isLive,
    },
  ];
}

