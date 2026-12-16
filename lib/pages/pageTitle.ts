/** Which part of an owner's page carries the page title (its h1). */
import { readTitle } from "@/lib/pages/titlePart";
import { readReviews } from "@/lib/pages/reviewsPart";
import { cleanGallery } from "@/lib/pages/parts/gallery";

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

export function pageTitleSection<T>(sections: T[]): T | undefined {
  return sections.find((s) => {
    const section = s as Record<string, any>;
    return section.enabled !== false && sectionHeading(section) !== "";
  });
}
