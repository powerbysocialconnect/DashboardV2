import { ImageIcon } from "lucide-react";
import type { PageSection } from "@/types/database";
import type { PartDef } from "./types";
import { applyLook, keepText } from "./look";
import { cleanTextStyle } from "@/lib/pages/style/textStyle";

export const imagePart: PartDef = {
  kind: "image",
  name: "Picture and text",
  hint: "A picture next to a short text, with an optional button.",
  icon: ImageIcon,
  sectionType: "image_text",
  defaults(id) {
    return { id, type: "image_text", heading: "", content: "", image_url: "", image_alt: "", image_position: "left" } as PageSection;
  },
  clean(raw) {
    const out: Record<string, unknown> = { ...raw, type: "image_text" };
    keepText(out, raw, "heading", 200);
    keepText(out, raw, "content", 5000);
    keepText(out, raw, "image_alt", 300);
    keepText(out, raw, "ctaLabel", 80);
    keepText(out, raw, "ctaLink", 2000);
    if (typeof raw.image_url === "string") {
      out.image_url = /^(\/(?![\/\\])|https:\/\/)/i.test(raw.image_url) && raw.image_url.length <= 2000 ? raw.image_url : "";
    }
    if (raw.image_position !== undefined) out.image_position = raw.image_position === "right" ? "right" : "left";
    applyLook(out, raw);
    const textStyle = cleanTextStyle(raw.text_style);
    if (textStyle) out.text_style = textStyle;
    else delete out.text_style;
    return out as unknown as PageSection;
  },
};
