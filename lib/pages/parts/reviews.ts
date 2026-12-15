import { Quote } from "lucide-react";
import type { PageSection } from "@/types/database";
import { generateSectionId } from "@/lib/pages/schemas";
import { cleanReviewItems, readReviews } from "@/lib/pages/reviewsPart";
import type { PartDef } from "./types";
import { cleanLook, cleanText } from "./look";

export const reviewsPart: PartDef = {
  kind: "reviews",
  name: "Reviews",
  hint: "Quotes from real customers. It stays hidden on your store until you add one.",
  icon: Quote,
  sectionType: "reviews",
  defaults(id) {
    return { id, type: "reviews", review_heading: "", review_items: [] } as PageSection;
  },
  clean(raw) {
    const out: Record<string, unknown> = {
      id: typeof raw.id === "string" ? raw.id : generateSectionId(),
      type: "reviews",
      review_heading: readReviews(raw as Parameters<typeof readReviews>[0]).heading || cleanText(raw.review_heading, 120),
      review_items: cleanReviewItems(raw.review_items),
    };
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    return out as unknown as PageSection;
  },
};
