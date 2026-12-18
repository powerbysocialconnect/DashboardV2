/**
 * Strict section schemas for the page builder.
 * Each section type has a defined structure — no raw HTML, no arbitrary payloads.
 */

import type { PageSection, PageSectionType } from "@/types/database";
import { isSectionHexColour } from "@/lib/themes/sectionColours";
import { validateTitleFields } from "./titlePart";
import { FAQ_MAX_ANSWER, FAQ_MAX_QUESTION, FAQ_MAX_ROWS } from "@/lib/pages/parts/faq";
import { validateReviewFields } from "./reviewsPart";
import { validateGallerySection } from "@/lib/pages/parts/gallery";

/** Human-readable labels for each section type */
export const SECTION_LABELS: Record<PageSectionType, string> = {
  hero: "Hero Section",
  text: "Text Block",
  image_text: "Image + Text",
  faq_accordion: "FAQ Accordion",
  contact_form: "Contact Form",
  cta_banner: "CTA Banner",
  testimonials: "Testimonials",
  spacer: "Spacer",
  title: "Title",
  faq_rows: "FAQ",
  reviews: "Reviews",
  gallery: "Photo Gallery",
  logo_strip: "Logo strip",
  numbers_bar: "Numbers bar",
  icon_row: "Icons with text",
};

/** Description for each section type */
export const SECTION_DESCRIPTIONS: Record<PageSectionType, string> = {
  hero: "Full-width banner with heading, subheading, and optional CTA button",
  text: "Rich text content block for paragraphs and information",
  image_text: "Side-by-side image and text layout",
  faq_accordion: "Expandable question and answer pairs",
  contact_form: "Contact information with an embedded form",
  cta_banner: "Call-to-action banner with button",
  testimonials: "Customer quotes and reviews",
  spacer: "Vertical spacing between sections",
  title: "A big title with an optional small label and second line",
  faq_rows: "Questions that open to show an answer, used by the page editor FAQ part",
  reviews: "Quotes from real customers, with optional stars. Hidden until a quote is added",
  gallery: "Grid or swipeable slider of up to 12 photos",
  logo_strip: "Partner, press or brand logos in a row",
  numbers_bar: "Key numbers or milestones with short labels",
  icon_row: "Two to four icons with a short title and a line of text",
};

/** 
 * All allowed section types.
 * This is the single source of truth — the builder will only allow these types.
 */
export const ALLOWED_SECTION_TYPES: PageSectionType[] = [
  "hero",
  "text",
  "image_text",
  "faq_accordion",
  "contact_form",
  "cta_banner",
  "testimonials",
  "spacer",
  "title",
  "reviews",
  "gallery",
  "logo_strip",
  "numbers_bar",
];

/**
 * Types that only the page editor parts make (not offered in the admin page builder list),
 * but that the store and the save check must accept.
 */
export const PART_ONLY_SECTION_TYPES: PageSectionType[] = ["faq_rows"];

/** Generate a unique ID for a new section */
export function generateSectionId(): string {
  return `sec_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/** Create a blank section with default values for the given type */
export function createBlankSection(type: PageSectionType): PageSection {
  const base = { id: generateSectionId(), type };

  switch (type) {
    case "hero":
      return {
        ...base,
        heading: "Your Heading Here",
        subheading: "Your subheading goes here",
        button_text: "",
        button_url: "",
        background_image_url: "",
      };
    case "text":
      return {
        ...base,
        content: "Enter your text content here...",
      };
    case "image_text":
      return {
        ...base,
        heading: "Section Title",
        content: "Describe this section...",
        image_url: "",
        image_alt: "",
        image_position: "left",
      };
    case "faq_accordion":
      return {
        ...base,
        heading: "Frequently Asked Questions",
        items: [
          { question: "What is your return policy?", answer: "We offer 30-day returns on all items." },
        ],
      };
    case "contact_form":
      return {
        ...base,
        form_heading: "Get in Touch",
        email: "",
        phone: "",
        address: "",
      };
    case "cta_banner":
      return {
        ...base,
        cta_heading: "Ready to get started?",
        cta_description: "Take the next step today.",
        cta_button_text: "Shop Now",
        cta_button_url: "/",
        cta_background_color: "#000000",
      };
    case "testimonials":
      return {
        ...base,
        heading: "What Our Customers Say",
        testimonials: [
          { name: "Jane Doe", role: "Customer", quote: "Amazing experience!", avatar_url: "" },
        ],
      };
    case "gallery":
      return {
        ...base,
        heading: "",
        layout: "grid",
        columns: 3,
        lightbox: true,
        photos: [{ id: "photo_1", url: "", alt: "", caption: "" }],
      };
    case "spacer":
      return {
        ...base,
        height: 64,
      };
    case "faq_rows":
      return {
        ...base,
        items: [],
      };
    case "title":
      return {
        ...base,
        title_text: "",
        title_size: "l",
        title_label: "",
        title_subtitle: "",
        title_align: "left",
        title_level: "h2",
      };
    case "reviews":
      return { ...base, review_heading: "", review_items: [] };
    case "logo_strip":
      return {
        ...base,
        logo_label: "",
        logo_layout: "row",
        logo_grayscale: false,
        logos: [],
      };
    case "numbers_bar":
      return {
        ...base,
        numbers_count_up: true,
        numbers: [],
      };
    default:
      return base;
  }
}

/**
 * Validate that a section payload strictly conforms to its type schema.
 * Returns true if valid, or an error message string.
 */
export function validateSection(section: PageSection): true | string {
  if (!section.id || typeof section.id !== "string") {
    return "Section must have a valid id";
  }
  if (!ALLOWED_SECTION_TYPES.includes(section.type) && !PART_ONLY_SECTION_TYPES.includes(section.type) && section.type !== "icon_row") {
    return `Invalid section type: ${section.type}`;
  }

  if (section.sectionStyle !== undefined) {
    if (typeof section.sectionStyle !== "object" || section.sectionStyle === null || Array.isArray(section.sectionStyle)) {
      return "Section style must be an object";
    }
    const { backgroundColor, textColor } = section.sectionStyle;
    if (backgroundColor !== undefined && backgroundColor !== "" && !isSectionHexColour(backgroundColor)) {
      return "Section background colour must be a valid hex colour";
    }
    if (textColor !== undefined && textColor !== "" && !isSectionHexColour(textColor)) {
      return "Section text colour must be a valid hex colour";
    }
  }

  switch (section.type) {
    case "hero":
      if (typeof section.heading !== "string") return "Hero section requires a heading";
      break;
    case "text":
      if (typeof section.content !== "string") return "Text section requires content";
      break;
    case "image_text":
      if (typeof section.content !== "string") return "Image+Text section requires content";
      if (section.image_position && !["left", "right"].includes(section.image_position)) {
        return "Image position must be 'left' or 'right'";
      }
      break;
    case "faq_accordion":
      if (!Array.isArray(section.items)) return "FAQ section requires items array";
      for (const item of section.items) {
        if (typeof item.question !== "string" || typeof item.answer !== "string") {
          return "Each FAQ item must have question and answer strings";
        }
      }
      break;
    case "contact_form":
      // Minimal validation — all contact fields are optional
      break;
    case "cta_banner":
      if (typeof section.cta_heading !== "string") return "CTA section requires a heading";
      break;
    case "testimonials":
      if (!Array.isArray(section.testimonials)) return "Testimonials section requires a testimonials array";
      for (const t of section.testimonials) {
        if (typeof t.name !== "string" || typeof t.quote !== "string") {
          return "Each testimonial must have name and quote strings";
        }
      }
      break;
    case "gallery": {
      const galleryCheck = validateGallerySection(section as unknown as Record<string, unknown>);
      if (galleryCheck !== true) return galleryCheck;
      break;
    }
    case "spacer":
      if (section.height !== undefined && (typeof section.height !== "number" || section.height < 0 || section.height > 500)) {
        return "Spacer height must be a number between 0 and 500";
      }
      break;
    case "faq_rows": {
      if (!Array.isArray(section.items)) return "FAQ requires a list of questions";
      if (section.items.length > FAQ_MAX_ROWS) return `A FAQ can have up to ${FAQ_MAX_ROWS} questions`;
      for (const row of section.items) {
        if (!row || typeof row !== "object") return "Each FAQ question must be a question and answer";
        const r = row as Record<string, unknown>;
        if (typeof r.question !== "string" || typeof r.answer !== "string") {
          return "Each FAQ question must have a question and an answer";
        }
        if (r.question.length > FAQ_MAX_QUESTION || r.answer.length > FAQ_MAX_ANSWER) {
          return "A FAQ question or answer is too long";
        }
      }
      break;
    }
    case "reviews": {
      const reviewCheck = validateReviewFields(section as any);
      if (reviewCheck !== true) return reviewCheck;
      break;
    }
    case "title": {
      const titleCheck = validateTitleFields(section as any);
      if (titleCheck !== true) return titleCheck;
      break;
    }
    case "logo_strip": {
      if (section.logos !== undefined && !Array.isArray(section.logos)) {
        return "Logo strip requires a logos list";
      }
      if (Array.isArray(section.logos) && section.logos.length > 8) {
        return "Logo strip can have up to 8 logos";
      }
      if (Array.isArray(section.logos)) {
        for (const item of section.logos) {
          if (!item || typeof item !== "object") return "Each logo must be an object";
          const img = (item as any).image_url;
          if (typeof img === "string" && img && !/^(\/(?![\/\\])|https:\/\/)/i.test(img)) {
            return "A logo picture address is not allowed";
          }
        }
      }
      break;
    }
    case "icon_row": {
      const any = section as Record<string, any>;
      if (!Array.isArray(any.items)) return "Icons with text needs a list of items";
      if (any.items.length < 2 || any.items.length > 4) return "Icons with text needs 2 to 4 items";
      for (const item of any.items) {
        if (!item || typeof item !== "object") return "Each icon row must have an icon, a title and a line of text";
        if (typeof item.icon !== "string" || typeof item.title !== "string" || typeof item.text !== "string") {
          return "Each icon row must have an icon, a title and a line of text";
        }
      }
      break;
    }
    case "numbers_bar": {
      if (section.numbers !== undefined && !Array.isArray(section.numbers)) {
        return "Numbers bar requires a numbers list";
      }
      if (Array.isArray(section.numbers) && section.numbers.length > 4) {
        return "Numbers bar can have up to 4 items";
      }
      break;
    }
  }

  return true;
}

/**
 * Validate an entire content_json payload.
 * Returns true if all sections are valid, or the first error message.
 */
export function validateContentJson(sections: PageSection[]): true | string {
  if (!Array.isArray(sections)) return "content_json must be an array";
  for (let i = 0; i < sections.length; i++) {
    const result = validateSection(sections[i]);
    if (result !== true) return `Section ${i + 1}: ${result}`;
  }
  return true;
}
