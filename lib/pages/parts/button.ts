import { MousePointerClick } from "lucide-react";
import type { PageSection } from "@/types/database";
import type { PartDef } from "./types";
import { applyLook, keepText } from "./look";
import { cleanTextStyle } from "@/lib/pages/style/textStyle";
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
    const out: Record<string, unknown> = { ...raw, type: "cta_banner" };
    keepText(out, raw, "cta_heading", 200);
    keepText(out, raw, "cta_description", 1000);
    keepText(out, raw, "cta_button_text", 80);
    keepText(out, raw, "cta_button_url", 2000);
    // Button style fields are kept only when the part already has them, so older parts stay unchanged.
    if (raw.cta_button_style !== undefined || raw.cta_button_shape !== undefined || raw.cta_button_size !== undefined) {
      const bs = readButtonStyle(raw);
      out.cta_button_style = bs.style;
      out.cta_button_shape = bs.shape;
      out.cta_button_size = bs.size;
      out.cta_button_arrow = bs.arrow;
    }
    applyLook(out, raw);
    const textStyle = cleanTextStyle(raw.text_style);
    if (textStyle) out.text_style = textStyle;
    else delete out.text_style;
    return out as unknown as PageSection;
  },
};
