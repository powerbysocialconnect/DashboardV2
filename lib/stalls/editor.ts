/**
 * What the theme editor shows for a stall. The limits themselves live in look.ts and are enforced when
 * a look is saved; this only decides which controls are open and which are shown locked.
 */
import type { ThemeFieldDefinition, ThemeSectionDefinition, ThemeTokenDefinition } from "@/lib/themes/types";
import { STALL_DETAIL_COLOUR_KEYS, isFreeStallToken, isPaidStallField } from "./look";
import { getStallPlanLimits } from "./plans";

export interface LockedStallControl {
  label: string;
  plan: "Plus" | "Pro";
}

/** Example-only settings: a real stall gets these from its own settings, so the editor leaves them out. */
const EXAMPLE_ONLY_FIELDS: Record<string, readonly string[]> = {
  header: ["showSampleBadge"],
  profile: ["socials", "socialShape"],
  share_stall: ["displayUrl", "qrImage"],
};

/** One section split into the settings this plan may change and the ones it sees locked. */
export function stallSectionForPlan(
  section: ThemeSectionDefinition,
  planName: string | null | undefined
): { section: ThemeSectionDefinition; locked: LockedStallControl[] } {
  const limits = getStallPlanLimits(planName);
  const locked: LockedStallControl[] = [];
  const fields: ThemeFieldDefinition[] = [];
  // Pro only: Basic and Plus see one locked note. The saved text is kept and shows again on Pro.
  if (section.id === "announcement_bar" && !limits.announcementBar) {
    return {
      section: { ...section, fields: [] },
      locked: [{ label: "Announcement bar is a Pro feature. Your text is saved.", plan: "Pro" }],
    };
  }
  for (const field of section.fields) {
    if (EXAMPLE_ONLY_FIELDS[section.id]?.includes(field.key)) continue;
    if (section.id === "footer" && field.key === "hideBranding" && !limits.allowRemoveBranding) {
      locked.push({ label: "Hide “Made with PixeoCommerce”", plan: "Plus" });
    } else if (!limits.allowFullCustomisation && isPaidStallField(field)) {
      // One line covers the whole background group; its colours and image follow it.
      if (field.key === "bgKind") locked.push({ label: "Section background: colour, gradient, image or pattern", plan: "Plus" });
      else if (!field.key.startsWith("bg") && field.type !== "color" && !field.isButtonColourField) {
        locked.push({ label: field.label, plan: "Plus" });
      }
    } else if (!limits.allowFullCustomisation && field.type === "repeater" && field.itemFields) {
      fields.push({ ...field, itemFields: field.itemFields.filter((f) => !isPaidStallField(f)) });
    } else {
      fields.push(field);
    }
  }
  return {
    section: {
      ...section,
      fields,
      ...(limits.allowFullCustomisation ? {} : { supportsSectionColours: false }),
    },
    locked,
  };
}

/** The look settings this plan may change, and the ones it sees locked. */
export function stallTokensForPlan(
  tokens: ThemeTokenDefinition[],
  planName: string | null | undefined
): { tokens: ThemeTokenDefinition[]; locked: LockedStallControl[] } {
  if (getStallPlanLimits(planName).allowFullCustomisation) return { tokens, locked: [] };
  // Basic keeps the button picker (free presets only); the picker shows the rest locked.
  const isOpen = (key: string) => isFreeStallToken(key) || key === "buttonStyle";
  const paid = tokens.filter((t) => !isOpen(t.key));
  return {
    tokens: tokens.filter((t) => isOpen(t.key)),
    locked: [
      { label: "Every colour, one by one", plan: "Plus" },
      ...paid
        .filter((t) => (t.type === "font" || t.type === "select") && t.key !== "buttonPack")
        .map((t) => ({ label: t.label, plan: "Plus" as const })),
    ],
  };
}

/** Colours that a ready-made palette puts back to automatic, so none of the last look stays behind. */
export const STALL_PALETTE_RESETS: readonly string[] = [...STALL_DETAIL_COLOUR_KEYS, "bgTo"];
