import { MousePointerClick } from "lucide-react";
import type { PageSection } from "@/types/database";
import type { PartDef } from "./types";
import { cleanTextStyle } from "@/lib/pages/style/textStyle";
import { cleanLook, cleanText } from "./look";
import { readButtonStyle } from "./buttonStyle";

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
    // Keep the style fields only when the part already has them, so older parts stay unchanged.
    if (raw.cta_button_style !== undefined || raw.cta_button_shape !== undefined || raw.cta_button_size !== undefined) {
      const bs = readButtonStyle(raw);
      out.cta_button_style = bs.style;
      out.cta_button_shape = bs.shape;
      out.cta_button_size = bs.size;
      out.cta_button_arrow = bs.arrow;
    }
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    const textStyle = cleanTextStyle(raw.text_style);
    if (textStyle) out.text_style = textStyle;
    return out as unknown as PageSection;
  },
};
