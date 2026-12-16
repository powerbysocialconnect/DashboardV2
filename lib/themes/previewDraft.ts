import type { ThemeDefinition } from "./types";
import { mergeThemeConfigWithDefaults } from "./resolveThemeConfig";
import { validateThemeConfig } from "./validateThemeConfig";
import { orderThemeSections } from "./sectionOrder";
import { EDITOR_MESSAGE_TYPES } from "./editorPreviewBridge";
import { resolveThemeCode } from "./registry";
import { extractV2StorefrontOverrides } from "@/lib/stores/v2ThemeSettings";
import { mapTokensToLegacyThemeSettings } from "@/components/themes/shared/tokens";
import { flattenStructuredLinks } from "./linkValue";

type SectionMap = Record<string, Record<string, unknown>>;

/** The owner's unsaved changes, as the theme editor sends them to its preview iframe. */
export interface EditorDraft {
  themeCode: string;
  tokens: Record<string, unknown>;
  sections: SectionMap;
  /** Empty means the theme's own order. */
  order: string[];
  /** Empty means the logo saved on the store. */
  logoUrl: string;
}

export interface EditorDraftMessage {
  type: typeof EDITOR_MESSAGE_TYPES.DRAFT;
  payload: EditorDraft;
}

export function buildEditorDraftMessage(draft: EditorDraft): EditorDraftMessage {
  return { type: EDITOR_MESSAGE_TYPES.DRAFT, payload: draft };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * Reads a draft message. Returns null for any other message or a draft for another theme.
 * Both codes are compared canonically, so a legacy code ("portfolio") matches its theme ("groundwork").
 */
export function parseEditorDraftMessage(data: unknown, themeCode: string): EditorDraft | null {
  const message = asRecord(data);
  if (message.type !== EDITOR_MESSAGE_TYPES.DRAFT) return null;
  const payload = asRecord(message.payload);
  const canonical = resolveThemeCode(themeCode);
  if (typeof payload.themeCode !== "string" || resolveThemeCode(payload.themeCode) !== canonical) return null;
  const sections: SectionMap = {};
  for (const [id, value] of Object.entries(asRecord(payload.sections))) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      sections[id] = value as Record<string, unknown>;
    }
  }
  return {
    themeCode: canonical,
    tokens: asRecord(payload.tokens),
    sections,
    order: Array.isArray(payload.order)
      ? payload.order.filter((id): id is string => typeof id === "string")
      : [],
    logoUrl: typeof payload.logoUrl === "string" ? payload.logoUrl : "",
  };
}

/**
 * Turns a draft into the settings and sections a theme renders. The preview page uses it on the
 * server for a draft in the address, and in the browser for each draft the editor sends, so both
 * always look the same. `trusted` skips validation and is for admins only.
 */
export function resolvePreviewDraft(
  themeDef: ThemeDefinition,
  draft: Pick<EditorDraft, "tokens" | "sections" | "order">,
  trusted: boolean
): { settings: Record<string, unknown>; sections: Record<string, unknown>[] } {
  let { tokens, sections } = draft;
  if (!trusted) {
    const { sanitized } = validateThemeConfig(themeDef, { tokens, sections });
    tokens = sanitized.tokens;
    sections = sanitized.sections;
  }

  const resolved = mergeThemeConfigWithDefaults(themeDef, { tokens, sections });
  const previewSections = flattenStructuredLinks(resolved.sections as SectionMap);

  return {
    settings: {
      ...mapTokensToLegacyThemeSettings(resolved.tokens),
      ...tokens,
      ...extractV2StorefrontOverrides({
        resolvedSections: previewSections,
        storedSections: flattenStructuredLinks(sections),
      }),
    },
    sections: orderThemeSections(themeDef, draft.order).map((def) => ({
      id: def.id,
      type: def.type,
      ...(previewSections[def.id] || {}),
    })),
  };
}
