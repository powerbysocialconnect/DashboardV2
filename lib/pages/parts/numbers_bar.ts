import { Hash } from "lucide-react";
import type { PageSection } from "@/types/database";
import type { PartDef } from "./types";
import { cleanLook, cleanText } from "./look";

export const NUMBERS_BAR_MIN = 2;
export const NUMBERS_BAR_MAX = 4;

export interface NumbersBarItem {
  id: string;
  value: string;
  label: string;
}

function makeNumberItem(index: number): NumbersBarItem {
  return {
    id: `num_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    value: "",
    label: "",
  };
}

function cleanNumberItem(raw: unknown, index: number): NumbersBarItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === "string" && r.id.trim() ? r.id.slice(0, 60) : `num_${index}`;
  return {
    id,
    value: cleanText(r.value, 24),
    label: cleanText(r.label, 60),
  };
}

export function readNumbersBar(raw: Record<string, unknown>) {
  const countUp = raw.numbers_count_up === undefined ? true : Boolean(raw.numbers_count_up);
  const items = Array.isArray(raw.numbers)
    ? raw.numbers
        .slice(0, NUMBERS_BAR_MAX)
        .map((item, idx) => cleanNumberItem(item, idx))
        .filter((x): x is NumbersBarItem => x !== null)
    : [];
  return { countUp, items };
}

/** Items that have a number/text or a label. Only these render on the live store. */
export function filledNumberItems(items: NumbersBarItem[]): NumbersBarItem[] {
  return items.filter((n) => n.value.trim().length > 0 || n.label.trim().length > 0);
}

export interface ParsedCountUp {
  prefix: string;
  target: number;
  decimals: number;
  suffix: string;
  hasCommas: boolean;
}

/** Extracts the first number from a short stat string like "15,000+" or "4.9/5" for count-up. */
export function parseNumberForCountUp(raw: string): ParsedCountUp | null {
  const match = raw.match(/^(.*?)(\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!match) return null;
  const [, prefix, numStr, suffix] = match;
  const hasCommas = numStr.includes(",");
  const normalized = numStr.replace(/,/g, "");
  const target = Number(normalized);
  if (!Number.isFinite(target) || target <= 0) return null;
  const dotIdx = normalized.indexOf(".");
  const decimals = dotIdx >= 0 ? normalized.length - dotIdx - 1 : 0;
  return { prefix, target, decimals, suffix, hasCommas };
}

export function formatCountUpValue(parsed: ParsedCountUp, progress: number): string {
  const current = parsed.target * Math.min(1, Math.max(0, progress));
  const fixed = parsed.decimals > 0 ? current.toFixed(parsed.decimals) : String(Math.round(current));
  if (!parsed.hasCommas) return `${parsed.prefix}${fixed}${parsed.suffix}`;
  const [intPart, decPart] = fixed.split(".");
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${parsed.prefix}${decPart !== undefined ? `${withCommas}.${decPart}` : withCommas}${parsed.suffix}`;
}

export const numbersBarPart: PartDef = {
  kind: "numbers_bar",
  name: "Numbers bar",
  hint: "Highlight 2 to 4 key numbers or milestones.",
  icon: Hash,
  sectionType: "numbers_bar",
  defaults(id) {
    return {
      id,
      type: "numbers_bar",
      numbers_count_up: true,
      numbers: [makeNumberItem(1), makeNumberItem(2), makeNumberItem(3)],
    } as PageSection;
  },
  clean(raw) {
    const parsed = readNumbersBar(raw);
    const out: Record<string, unknown> = {
      id: typeof raw.id === "string" ? raw.id : "",
      type: "numbers_bar",
      numbers_count_up: parsed.countUp,
      numbers: parsed.items,
    };
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    return out as unknown as PageSection;
  },
};
