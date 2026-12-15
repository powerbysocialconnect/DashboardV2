import { ImageIcon } from "lucide-react";
import type { PageSection } from "@/types/database";
import type { PartDef } from "./types";
import { cleanTextStyle } from "@/lib/pages/style/textStyle";
import { cleanLook, cleanText } from "./look";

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
    const image_url = cleanText(raw.image_url, 2000);
    const out: Record<string, unknown> = {
      id: raw.id,
      type: "image_text",
      heading: cleanText(raw.heading, 200),
      content: cleanText(raw.content, 5000),
      image_url: /^(\/|https:\/\/)/i.test(image_url) ? image_url : "",
      image_alt: cleanText(raw.image_alt, 300),
      image_position: raw.image_position === "right" ? "right" : "left",
      ctaLabel: cleanText(raw.ctaLabel, 80),
      ctaLink: cleanText(raw.ctaLink, 2000),
    };
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    const textStyle = cleanTextStyle(raw.text_style);
    if (textStyle) out.text_style = textStyle;
    return out as unknown as PageSection;
  },
};
