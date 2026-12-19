import { Type } from "lucide-react";
import type { PageSection } from "@/types/database";
import { plainTextToTiptapDoc } from "@/lib/pages/richText";
import type { PartDef } from "./types";
import { applyLook, keepText } from "./look";
import { cleanTextStyle } from "@/lib/pages/style/textStyle";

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
    const out: Record<string, unknown> = { ...raw, type: "text" };
    keepText(out, raw, "content", 20000);
    applyLook(out, raw);
    const textStyle = cleanTextStyle(raw.text_style);
    if (textStyle) out.text_style = textStyle;
    else delete out.text_style;
    return out as unknown as PageSection;
  },
};

/** Divider line: a text part that holds only a horizontal rule. */
export const DIVIDER_DOC = { type: "doc", content: [{ type: "horizontalRule" }, { type: "paragraph" }] };
