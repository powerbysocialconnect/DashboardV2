import { Heading } from "lucide-react";
import type { PageSection } from "@/types/database";
import { generateSectionId } from "@/lib/pages/schemas";
import { readTitle } from "@/lib/pages/titlePart";
import type { PartDef } from "./types";
import { cleanTextStyle } from "@/lib/pages/style/textStyle";
import { cleanLook } from "./look";

export const titlePart: PartDef = {
  kind: "title",
  name: "Title",
  hint: "A big title for the top of a page or a section.",
  icon: Heading,
  sectionType: "title",
  defaults(id) {
    return {
      id,
      type: "title",
      title_text: "",
      title_size: "l",
      title_label: "",
      title_subtitle: "",
      title_align: "left",
      title_level: "h2",
    } as PageSection;
  },
  clean(raw) {
    const t = readTitle(raw as Parameters<typeof readTitle>[0]);
    const out: Record<string, unknown> = {
      id: typeof raw.id === "string" ? raw.id : generateSectionId(),
      type: "title",
      title_text: t.text,
      title_size: t.size,
      title_label: t.label,
      title_subtitle: t.subtitle,
      title_align: t.align,
      title_level: t.level,
    };
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    const textStyle = cleanTextStyle(raw.text_style);
    if (textStyle) out.text_style = textStyle;
    return out as unknown as PageSection;
  },
};

