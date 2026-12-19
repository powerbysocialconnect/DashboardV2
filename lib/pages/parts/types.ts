import type { LucideIcon } from "lucide-react";
import type { PageSection } from "@/types/database";

/** The part kinds an owner can add. Each maps to one stored section type. */
export type PartKind = "title" | "text" | "image" | "icon_row" | "button" | "faq" | "reviews" | "gallery" | "logo_strip" | "numbers_bar" | "space";

/**
 * One part definition. Every part lives in lib/pages/parts/<kind>.ts and is
 * listed once in lib/pages/parts/index.ts.
 */
export interface PartDef {
  kind: PartKind;
  /** Plain-word name shown to owners. */
  name: string;
  /** One line of help shown in the editor. */
  hint: string;
  icon: LucideIcon;
  /** Stored section type (what the storefront reads). */
  sectionType: PageSection["type"];
  /** A new part with safe, empty defaults. */
  defaults(id: string): PageSection;
  /** Rebuilds a part from untrusted input, keeping only known, length-capped fields. */
  clean(raw: Record<string, unknown>): PageSection;
}
