import { MousePointerClick } from "lucide-react";
import type { PageSection } from "@/types/database";
import type { PartDef } from "./types";
import { cleanLook, cleanText } from "./look";

export const buttonPart: PartDef = {
  kind: "button",
  name: "Button",
  hint: "A short message with one big button.",
  icon: MousePointerClick,
  sectionType: "cta_banner",
  defaults(id) {
    return {
      id,
      type: "cta_banner",
      cta_heading: "",
      cta_description: "",
      cta_button_text: "",
      cta_button_url: "",
      cta_background_color: "",
    } as PageSection;
  },
  clean(raw) {
    const out: Record<string, unknown> = {
      id: raw.id,
      type: "cta_banner",
      cta_heading: cleanText(raw.cta_heading, 200),
      cta_description: cleanText(raw.cta_description, 1000),
      cta_button_text: cleanText(raw.cta_button_text, 80),
      cta_button_url: cleanText(raw.cta_button_url, 2000),
      cta_background_color: "",
    };
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    return out as unknown as PageSection;
  },
};
