import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { kitHref } from "@/components/themes/shop-kit/shared";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";

/** kitHref that is also empty, on a live shop, for a page the owner has not published (it would be a 404). */
export function usePageHref(): (url: unknown) => string {
  const { isPreview, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  return (url) => (!isPreview && isUnpublishedPageLink(url, settings?.publishedPageSlugs) ? "" : kitHref(url, getStoreLink));
}
