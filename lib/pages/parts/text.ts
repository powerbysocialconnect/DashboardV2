import { Type } from "lucide-react";
import type { PageSection } from "@/types/database";
import { plainTextToTiptapDoc } from "@/lib/pages/richText";
import type { PartDef } from "./types";
import { cleanTextStyle } from "@/lib/pages/style/textStyle";
import { cleanLook, cleanText } from "./look";

export const textPart: PartDef = {
  kind: "text",
  name: "Text",
  hint: "Headings, paragraphs, lists, links and pictures.",
  icon: Type,
  sectionType: "text",
  defaults(id) {
    return { id, type: "text", content: "", content_doc: plainTextToTiptapDoc("") } as PageSection;
  },
  clean(raw) {
    const content = cleanText(raw.content, 20000);
    const doc = raw.content_doc && typeof raw.content_doc === "object" ? raw.content_doc : plainTextToTiptapDoc(content);
    const out: Record<string, unknown> = { id: raw.id, type: "text", content, content_doc: doc };
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    const textStyle = cleanTextStyle(raw.text_style);
    if (textStyle) out.text_style = textStyle;
    return out as unknown as PageSection;
  },
};

/** Divider line: a text part that holds only a horizontal rule. */
export const DIVIDER_DOC = { type: "doc", content: [{ type: "horizontalRule" }, { type: "paragraph" }] };
