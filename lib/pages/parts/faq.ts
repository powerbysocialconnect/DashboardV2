import { HelpCircle } from "lucide-react";
import type { PageSection } from "@/types/database";
import type { PartDef } from "./types";
import { cleanLook, cleanText } from "./look";

/**
 * FAQ part: questions that open to show an answer. Stored as a "faq_rows" section, so the
 * older "faq_accordion" pages keep their own look.
 */
export const FAQ_MAX_ROWS = 30;
export const FAQ_MAX_QUESTION = 300;
export const FAQ_MAX_ANSWER = 3000;

export interface FaqRow {
  id: string;
  question: string;
  answer: string;
}

export function newFaqRowId(): string {
  return `faq_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function newFaqRow(): FaqRow {
  return { id: newFaqRowId(), question: "", answer: "" };
}

/** Keep only known fields, cut long text, give every row a unique id. Empty rows are kept so the owner can finish them. */
export function cleanFaqRows(raw: unknown): FaqRow[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const rows: FaqRow[] = [];
  for (const item of raw.slice(0, FAQ_MAX_ROWS)) {
    if (!item || typeof item !== "object") continue;
    const any = item as Record<string, unknown>;
    let id = typeof any.id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(any.id) ? any.id : "";
    if (!id || seen.has(id)) id = newFaqRowId();
    seen.add(id);
    rows.push({
      id,
      question: cleanText(any.question, FAQ_MAX_QUESTION).trim(),
      answer: cleanText(any.answer, FAQ_MAX_ANSWER).trim(),
    });
  }
  return rows;
}

/** Rows the store shows: a question and an answer, both filled in. */
export function publicFaqRows(raw: unknown): FaqRow[] {
  return cleanFaqRows(raw).filter((row) => row.question !== "" && row.answer !== "");
}

export const faqPart: PartDef = {
  kind: "faq",
  name: "FAQ",
  hint: "Questions and answers. Visitors tap a question to read its answer.",
  icon: HelpCircle,
  sectionType: "faq_rows",
  defaults(id) {
    // No sample questions: an empty FAQ shows nothing on the store until the owner adds real ones.
    return { id, type: "faq_rows", items: [] } as unknown as PageSection;
  },
  clean(raw) {
    const out: Record<string, unknown> = {
      id: typeof raw.id === "string" ? raw.id : newFaqRowId(),
      type: "faq_rows",
      items: cleanFaqRows(raw.items),
    };
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    return out as unknown as PageSection;
  },
};
