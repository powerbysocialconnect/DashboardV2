/** Which part of an owner's page carries the page title (its h1). */
import { readTitle } from "@/lib/pages/titlePart";
import { readReviews } from "@/lib/pages/reviewsPart";
import { cleanGallery } from "@/lib/pages/parts/gallery";
import { liveCollectionTiles, socialGridImages } from "@/lib/themes/liveSectionContent";

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** The words a part shows as its heading; "" when it shows none. */
export function sectionHeading(section: Record<string, any>): string {
  switch (section.type) {
    case "hero":
      return text(section.overlayHeading ?? section.heading);
    case "contact_form":
      return text(section.form_heading);
    case "cta_banner":
      return text(section.cta_heading);
    case "title":
      return text(readTitle(section).text);
    case "reviews": {
      const { heading, items } = readReviews(section as any);
      return items.length > 0 ? text(heading) : "";
    }
    case "gallery": {
      const gallery = cleanGallery(section);
      return gallery.photos.some((p) => Boolean(p.url)) ? text(gallery.heading) : "";
    }
    case "promotional_banner":
      return text(section.title ?? section.heading);
    case "brand_statement":
    case "category_grid":
    case "featured_products":
    case "newsletter":
    case "text":
    case "rich_text":
    case "image_text":
    case "image_with_text":
    case "faq":
    case "faq_accordion":
    case "testimonials":
    case "social_grid":
    case "social_gallery":
    case "collection_promo":
    case "promo_tiles":
      return text(section.heading);
    default:
      return "";
  }
}

/** What the page knows that decides whether a part shows at all. */
export interface LivePage {
  isPreview?: boolean;
  siteMode?: boolean;
  categories?: { id: string }[];
}

/** Mirrors the parts that draw nothing, heading included, when they have nothing to show. */
function drawsNothing(section: Record<string, any>, live: LivePage): boolean {
  if (section.type === "featured_products") return Boolean(live.siteMode);
  // The owner's preview draws the other parts with a placeholder.
  if (live.isPreview) return false;
  switch (section.type) {
    case "category_grid": {
      const categories = live.categories ?? [];
      const picked = Array.isArray(section.categoryIds) ? section.categoryIds : [];
      return section.source === "manual" && picked.length > 0
        ? !categories.some((c) => picked.includes(c.id))
        : categories.length === 0;
    }
    case "collection_promo":
    case "promo_tiles":
      return liveCollectionTiles(Array.isArray(section.tiles) ? section.tiles : [], false).length === 0;
    case "social_grid":
    case "social_gallery":
      return socialGridImages([1, 2, 3, 4, 5, 6].map((n) => section[`image${n}`]), false).length === 0;
    case "testimonials":
      return (section.testimonials || section.items || []).length === 0;
    default:
      return false;
  }
}

export function pageTitleSection<T>(sections: T[], live: LivePage = {}): T | undefined {
  return sections.find((s) => {
    const section = s as Record<string, any>;
    return section.enabled !== false && sectionHeading(section) !== "" && !drawsNothing(section, live);
  });
}
