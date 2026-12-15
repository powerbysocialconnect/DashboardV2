import type { LucideIcon } from "lucide-react";
import {
  CircleHelp,
  GalleryHorizontal,
  LayoutGrid,
  Mail,
  Megaphone,
  MessageSquareQuote,
  PanelsLeftRight,
  Sparkles,
} from "lucide-react";
import type { PageSection } from "@/types/database";
import { generateSectionId } from "@/lib/pages/schemas";
import { PART_DEFS, type PartDef } from "@/lib/pages/parts";

/**
 * Ready-made sections: a few parts put together with good settings, added to a page in one go.
 *
 * Preset format (one object per preset, data only):
 *   id      stable id, also used for tests
 *   name    plain-word name in the picker
 *   hint    one line under the name
 *   icon    Lucide icon for the picker card
 *   sketch  which small layout drawing the picker shows
 *   parts   the parts in order: { kind, set }
 *             kind  a part kind from the registry (lib/pages/parts)
 *             set   settings to change from that part's defaults (sizes, alignment, look...)
 *
 * Rules:
 *   - No words or photos are set. Every part starts empty, so nothing made up can reach a
 *     live store; the editor's own placeholders show where words go.
 *   - Each part is built with the registry's defaults() and then passed through its clean(),
 *     so a preset can never hold a field or value a part does not allow.
 *   - A preset shows only when every kind it uses is in the registry. Presets for parts that
 *     are still being built stay hidden until those parts land.
 *   - Titles use H2: a page has one H1, and a section added lower down is not it.
 */
export interface PresetPart {
  kind: string;
  set?: Record<string, unknown>;
}

export type PresetSketch = "hero" | "split" | "features" | "faq" | "reviews" | "cta" | "gallery" | "newsletter";

export interface Preset {
  id: string;
  name: string;
  hint: string;
  icon: LucideIcon;
  sketch: PresetSketch;
  parts: PresetPart[];
}

const SPACE_L = { look: { spaceAbove: "l", spaceBelow: "l" } };
const SPACE_M = { look: { spaceAbove: "m", spaceBelow: "m" } };

export const PRESETS: readonly Preset[] = [
  {
    id: "hero",
    name: "Big welcome",
    hint: "A large title, a short line and one button.",
    icon: Sparkles,
    sketch: "hero",
    parts: [
      { kind: "title", set: { title_size: "xl", title_align: "center", title_level: "h2", ...SPACE_L } },
      { kind: "button", set: { cta_button_style: "outline", cta_button_shape: "pill", cta_button_size: "l", cta_button_arrow: true } },
    ],
  },
  {
    id: "about",
    name: "About, picture and text",
    hint: "A photo next to a few lines about you.",
    icon: PanelsLeftRight,
    sketch: "split",
    parts: [{ kind: "image", set: { image_position: "left", ...SPACE_M } }],
  },
  {
    id: "features",
    name: "Three reasons",
    hint: "A title and three icons, each with a short line.",
    icon: LayoutGrid,
    sketch: "features",
    parts: [
      { kind: "title", set: { title_size: "m", title_align: "center", title_level: "h2" } },
      { kind: "icon_row", set: SPACE_M },
    ],
  },
  {
    id: "faq",
    name: "Questions and answers",
    hint: "A title and questions that open when tapped.",
    icon: CircleHelp,
    sketch: "faq",
    parts: [
      { kind: "title", set: { title_size: "m", title_align: "left", title_level: "h2" } },
      { kind: "faq", set: SPACE_M },
    ],
  },
  {
    id: "reviews",
    name: "Customer reviews",
    hint: "A title and real words from your customers.",
    icon: MessageSquareQuote,
    sketch: "reviews",
    parts: [
      { kind: "title", set: { title_size: "m", title_align: "center", title_level: "h2" } },
      { kind: "reviews", set: SPACE_M },
    ],
  },
  {
    id: "cta",
    name: "Call to action",
    hint: "One message on your brand colour with a button.",
    icon: Megaphone,
    sketch: "cta",
    parts: [{ kind: "button", set: { cta_button_style: "outline", cta_button_shape: "square", cta_button_size: "l" } }],
  },
  {
    id: "gallery",
    name: "Photo gallery",
    hint: "A title and a grid of photos visitors can tap to enlarge.",
    icon: GalleryHorizontal,
    sketch: "gallery",
    parts: [
      { kind: "title", set: { title_size: "m", title_align: "center", title_level: "h2" } },
      { kind: "gallery", set: SPACE_M },
    ],
  },
  {
    id: "newsletter",
    name: "Join the list",
    hint: "A title, a short line and a button to your sign-up page.",
    icon: Mail,
    sketch: "newsletter",
    parts: [
      { kind: "title", set: { title_size: "m", title_align: "center", title_level: "h2", ...SPACE_M } },
      { kind: "button", set: { cta_button_style: "outline", cta_button_shape: "rounded", cta_button_size: "m" } },
    ],
  },
];

function findDef(kind: string, defs: readonly PartDef[]): PartDef | undefined {
  return defs.find((d) => d.kind === kind);
}

/** Presets whose parts are all in the registry. */
export function availablePresets(defs: readonly PartDef[] = PART_DEFS): Preset[] {
  return PRESETS.filter((p) => p.parts.every((pp) => findDef(pp.kind, defs)));
}

/**
 * The parts for one preset, ready to add to a page: fresh ids, the part's defaults, the
 * preset's settings, then the part's own clean(). Returns null when a part is not available.
 */
export function buildPreset(
  preset: Preset,
  defs: readonly PartDef[] = PART_DEFS,
  newId: () => string = generateSectionId
): PageSection[] | null {
  const out: PageSection[] = [];
  for (const pp of preset.parts) {
    const def = findDef(pp.kind, defs);
    if (!def) return null;
    const id = newId();
    const base = def.defaults(id) as unknown as Record<string, unknown>;
    // id and type always come from the part itself, never from a preset.
    const merged = { ...base, ...(pp.set ?? {}), id, type: base.type };
    out.push(def.clean(merged));
  }
  return out;
}
