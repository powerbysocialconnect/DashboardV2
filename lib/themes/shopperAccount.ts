/**
 * The header account icon of the shopping themes: where it goes and whether it shows.
 * Stores share the buyer account pages stalls use (/buying). The owner's own link and the
 * "off" switch always win; website mode never shows it.
 */
import { buildBuyerPagesUrl } from "@/lib/stores/routing";
import { isSafeLinkUrl } from "./linkValue";

export const SHOPPER_ACCOUNT_PATH = "/buying";
export const SHOPPER_ACCOUNT_LABEL = "My account";

export interface ShopperAccountLink {
  href: string;
  label: string;
}

export function shopperAccountLink(
  header: Record<string, unknown>,
  options: {
    isSiteMode?: boolean;
    getStoreLink: (path: string) => string;
    /** window.location.host once mounted; null during server rendering. */
    currentHost?: string | null;
    /** The header field holding the owner's own link. */
    linkKey?: string;
  }
): ShopperAccountLink | null {
  if (options.isSiteMode || header.showAccount === false) return null;
  const read = (key: string) => (typeof header[key] === "string" ? (header[key] as string).trim() : "");
  const label = read("accountLabel") || SHOPPER_ACCOUNT_LABEL;
  const saved = read(options.linkKey ?? "accountLink");
  // "/orders" was an old default that leads nowhere.
  const own = saved && !/^\/orders\/?$/.test(saved) && isSafeLinkUrl(saved) ? saved : "";
  if (own && !/^\/buying([/?#]|$)/.test(own)) {
    return { href: own.startsWith("/") ? options.getStoreLink(own) : own, label };
  }
  return { href: buildBuyerPagesUrl(own || SHOPPER_ACCOUNT_PATH, options.currentHost), label };
}
