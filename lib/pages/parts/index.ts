import { Minus } from "lucide-react";
import type { PageSection } from "@/types/database";
import { generateSectionId } from "@/lib/pages/schemas";
import { titlePart } from "./title";
import { textPart, DIVIDER_DOC } from "./text";
import { imagePart } from "./image";
import { iconRowPart } from "./iconRow";
import { buttonPart } from "./button";
import { faqPart } from "./faq";
import { galleryPart } from "./gallery";
import { spacePart } from "./space";
import { reviewsPart } from "./reviews";
import { logoStripPart } from "./logo_strip";
import { numbersBarPart } from "./numbers_bar";
import type { PartDef, PartKind } from "./types";

export type { PartDef, PartKind } from "./types";
export type { PartLook } from "./look";

/** One line per part. Order here is the order of the "Add to this page" buttons. */
export const PART_DEFS: PartDef[] = [titlePart, textPart, imagePart, iconRowPart, buttonPart, faqPart, reviewsPart, galleryPart, logoStripPart, numbersBarPart, spacePart];

export function partDef(kind: PartKind): PartDef {
  const def = PART_DEFS.find((d) => d.kind === kind);
  if (!def) throw new Error(`Unknown part kind: ${kind}`);
  return def;
}

/** Buttons in the "Add to this page" list. A divider is a text part with a rule in it. */
export interface PartAdder {
  id: string;
  label: string;
  icon: typeof Minus;
  make(): PageSection;
}

export const PART_ADDERS: PartAdder[] = [
  ...PART_DEFS.map((d) => ({
    id: d.kind,
    label: d.name,
    icon: d.icon,
    make: () => d.defaults(generateSectionId()),
  })),
];

// Insert the divider before Space, as in the original list.
PART_ADDERS.splice(PART_ADDERS.findIndex((a) => a.id === "space"), 0, {
  id: "divider",
  label: "Divider line",
  icon: Minus,
  make: () => ({ ...textPart.defaults(generateSectionId()), content_doc: DIVIDER_DOC }) as PageSection,
});
