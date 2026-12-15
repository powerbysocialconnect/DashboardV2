import { LayoutGrid } from "lucide-react";
import type { PageSection } from "@/types/database";
import { generateSectionId } from "@/lib/pages/schemas";
import type { PartDef } from "./types";
import { cleanLook } from "./look";

/**
 * "Icons with text" part: a row of 2 to 4 short trust points, each with a
 * Lucide icon, a title and one line of text (delivery, returns, support...).
 *
 * Stored values are plain text or a known icon id. No HTML, CSS or emoji.
 */
export const ICON_ROW_SECTION_TYPE = "icon_row" as const;
export const ICON_ROW_NAME = "Icons with text";
export const ICON_ROW_HINT = "Two to four icons with a short title and a line of text. Good for delivery, returns and support.";
export const ICON_ROW_MIN_ITEMS = 2;
export const ICON_ROW_MAX_ITEMS = 4;
export const ICON_ROW_TITLE_MAX = 48;
export const ICON_ROW_TEXT_MAX = 140;

export interface IconRowItem {
  icon: string;
  title: string;
  text: string;
}

export function iconRowCount(items: unknown): number {
  return Array.isArray(items) ? Math.min(ICON_ROW_MAX_ITEMS, Math.max(ICON_ROW_MIN_ITEMS, items.length)) : 3;
}

/**
 * The picker offers these 30 icons. The stored value is the id below, never a
 * component name, so a future rename cannot break saved pages.
 */
export const ICON_ROW_ICONS = [
  { id: "truck", label: "Delivery" },
  { id: "package", label: "Parcel" },
  { id: "rotate-ccw", label: "Returns" },
  { id: "shield-check", label: "Secure" },
  { id: "headphones", label: "Support" },
  { id: "star", label: "Star" },
  { id: "leaf", label: "Natural" },
  { id: "heart", label: "Loved" },
  { id: "badge-check", label: "Quality" },
  { id: "credit-card", label: "Payment" },
  { id: "gift", label: "Gift" },
  { id: "clock", label: "Fast" },
  { id: "map-pin", label: "Local" },
  { id: "phone", label: "Call us" },
  { id: "mail", label: "Email" },
  { id: "sparkles", label: "New" },
  { id: "thumbs-up", label: "Recommended" },
  { id: "award", label: "Award" },
  { id: "lock", label: "Private" },
  { id: "globe", label: "Worldwide" },
  { id: "wrench", label: "Repairs" },
  { id: "zap", label: "Quick" },
  { id: "recycle", label: "Recycled" },
  { id: "smile", label: "Friendly" },
  { id: "check-circle", label: "Checked" },
  { id: "flame", label: "Popular" },
  { id: "sun", label: "Fresh" },
  { id: "moon", label: "Night" },
  { id: "droplets", label: "Care" },
  { id: "scissors", label: "Made by hand" },
] as const;

export type IconRowIconId = (typeof ICON_ROW_ICONS)[number]["id"];

export const ICON_ROW_FALLBACK_ICON: IconRowIconId = "star";

const ICON_IDS = new Set<string>(ICON_ROW_ICONS.map((i) => i.id));

export function isIconRowIcon(value: unknown): value is IconRowIconId {
  return typeof value === "string" && ICON_IDS.has(value);
}

/** Plain text only: drop tags, control characters and extra whitespace. */
function plainText(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function cleanIconRowItem(raw: unknown): IconRowItem {
  const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    icon: isIconRowIcon(item.icon) ? item.icon : ICON_ROW_FALLBACK_ICON,
    title: plainText(item.title, ICON_ROW_TITLE_MAX),
    text: plainText(item.text, ICON_ROW_TEXT_MAX),
  };
}

/** Reads saved data into exactly 2 to 4 rows, padding or trimming as needed. */
export function readIconRow(part: unknown): IconRowItem[] {
  const source = part && typeof part === "object" ? (part as Record<string, unknown>) : {};
  const rawItems = Array.isArray(source.items) ? source.items : [];
  const items: IconRowItem[] = [];
  for (const rawItem of rawItems) {
    if (items.length >= ICON_ROW_MAX_ITEMS) break;
    items.push(cleanIconRowItem(rawItem));
  }
  while (items.length < ICON_ROW_MIN_ITEMS) {
    items.push({ icon: ICON_ROW_FALLBACK_ICON, title: "", text: "" });
  }
  return items;
}

export const iconRowPart: PartDef = {
  kind: "icon_row",
  name: ICON_ROW_NAME,
  hint: ICON_ROW_HINT,
  icon: LayoutGrid,
  sectionType: ICON_ROW_SECTION_TYPE,
  defaults(id) {
    return {
      id,
      type: ICON_ROW_SECTION_TYPE,
      items: [
        { icon: "truck", title: "", text: "" },
        { icon: "rotate-ccw", title: "", text: "" },
        { icon: "headphones", title: "", text: "" },
      ],
    } as unknown as PageSection;
  },
  clean(raw) {
    const out: Record<string, unknown> = {
      id: typeof raw.id === "string" ? raw.id : generateSectionId(),
      type: ICON_ROW_SECTION_TYPE,
      items: readIconRow(raw),
    };
    const look = cleanLook(raw.look);
    if (look) out.look = look;
    return out as unknown as PageSection;
  },
};
