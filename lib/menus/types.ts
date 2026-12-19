export type MenuLocation = "header" | "footer" | "custom";
export type MenuLinkType = "page" | "category" | "product" | "custom";

export interface StoreMenuItem {
  id: string;
  menuId: string;
  parentId: string | null;
  label: string;
  linkType: MenuLinkType;
  targetId: string | null;
  targetUrl: string | null;
  /** Resolved storefront href; empty string when target is missing/unpublished */
  resolvedHref: string;
  /** True in dashboard responses when target_id points to a deleted, unpublished, hidden, or inactive item */
  targetMissing?: boolean;
  /** Plain-English dashboard warning when targetMissing is true */
  missingReason?: string;
  openInNewTab: boolean;
  position: number;
  children?: StoreMenuItem[];
}

export interface StoreMenu {
  id: string;
  storeId: string;
  handle: string;
  title: string;
  location: MenuLocation;
  items: StoreMenuItem[];
}

export interface StoreMenuItemInput {
  label: string;
  linkType: MenuLinkType;
  targetId?: string | null;
  targetUrl?: string | null;
  openInNewTab?: boolean;
  children?: StoreMenuItemInput[];
}

export interface ResolvedStoreMenus {
  header: StoreMenuItem[];
  footer: StoreMenu[];
  source: "menus" | "pages_fallback";
}

export interface MenuUsageMap {
  pages: Record<string, string[]>;
  categories: Record<string, string[]>;
}
