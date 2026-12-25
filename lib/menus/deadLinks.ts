/**
 * Saved links that can stop leading anywhere after the owner saved them:
 * - the sale page while no product is discounted any more;
 * - a jump to a home section (for example "/#new") that the owner later hid or emptied.
 * The live store hides them; the Menus page keeps them with a plain note saying why,
 * and they come back by themselves when the store has a sale or the section is shown again.
 *
 * Pure TypeScript (no Supabase, no React) so unit tests can load it.
 */
import type { StoreMenuItem } from "@/lib/menus/types";
import { isBookPath } from "@/lib/bookings/live";
import { BK_SALE_PATH, isOnSale, renderedAnchors } from "@/themes/beauty-klub/homeAnchors";

export interface LiveLinkContext {
  /** Home anchors that render; null = not known (anchor links stay). */
  anchors: ReadonlySet<string> | null;
  /** True when a product is discounted; null = not known (the sale link stays). */
  hasSale: boolean | null;
  /** True when online bookings are live on a website; false hides /book; null/undefined = not judged. */
  bookingsLive?: boolean | null;
}

export const NO_SALE_NOTE = "Hidden on your store for now: no product is on sale. It comes back when one is.";
export const HIDDEN_SECTION_NOTE = "Hidden on your store for now: that part of your home page is off or empty. It comes back when it is shown again.";
export const BOOKINGS_OFF_NOTE = "Hidden on your website for now: online bookings are switched off. It comes back when bookings are on.";

/** Only Beauty Klub names its home sections; for other themes anchors are not judged. */
export function buildLiveLinkContext(input: {
  themeCode: string | null;
  sections: any[];
  products: any[] | null;
  /** Sale answer from a query over ALL products (storeHasSale); undefined = work it out from `products`. */
  hasSale?: boolean | null;
  /** Website bookings status; null/undefined leaves /book untouched for stalls and stores. */
  bookingsLive?: boolean | null;
}): LiveLinkContext {
  return {
    anchors: input.themeCode === "beauty-klub" && input.products ? renderedAnchors(input.sections, input.products) : null,
    hasSale: input.hasSale !== undefined ? input.hasSale : input.products ? input.products.some((p) => isOnSale(p)) : null,
    bookingsLive: input.bookingsLive ?? null,
  };
}

/** True when any saved link (at any depth) points at the sale page. */
export function linksToSalePage(items: StoreMenuItem[]): boolean {
  return items.some(
    (i) =>
      (i.linkType === "custom" && (i.resolvedHref || "").trim().split("?")[0] === BK_SALE_PATH) ||
      (Array.isArray(i.children) && linksToSalePage(i.children))
  );
}

function deadReason(item: StoreMenuItem, ctx: LiveLinkContext): string | null {
  if (item.linkType !== "custom" || item.targetMissing) return null;
  const url = (item.resolvedHref || "").trim();
  if (!url) return null;
  const path = url.split("?")[0];
  if (path === BK_SALE_PATH && ctx.hasSale === false) return NO_SALE_NOTE;
  if (isBookPath(url) && ctx.bookingsLive === false) return BOOKINGS_OFF_NOTE;
  const hash = url.startsWith("/#") ? url.slice(1) : url.startsWith("#") ? url : "";
  if (hash && /^#[^/?\s]+$/.test(hash) && ctx.anchors && !ctx.anchors.has(hash.slice(1))) return HIDDEN_SECTION_NOTE;
  return null;
}

/**
 * Flags dead saved links (targetMissing + a plain note). With `promote` (the live store) a flagged
 * parent that still has live dropdown children stays, pointing at its first live child.
 */
export function markDeadLinks(items: StoreMenuItem[], ctx: LiveLinkContext, opts: { promote?: boolean } = {}): StoreMenuItem[] {
  return items.map((item) => {
    const children = item.children?.length ? markDeadLinks(item.children, ctx, { promote: false }) : undefined;
    const reason = deadReason(item, ctx);
    if (!reason) return children ? { ...item, children } : item;
    const live = (children ?? []).filter((c) => !c.targetMissing);
    if (opts.promote && live.length > 0) {
      return { ...item, linkType: "custom" as const, targetId: null, targetUrl: null, resolvedHref: live[0].resolvedHref, openInNewTab: false, children };
    }
    return { ...item, targetMissing: true, missingReason: reason, ...(children ? { children } : {}) };
  });
}
